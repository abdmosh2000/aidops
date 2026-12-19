-- ============================================================================
-- AidOps · operations core: access control + atomic, idempotent transfers
--
-- ADDITIVE. Creates new tables beside the legacy prototype tables (profiles,
-- locations, inventory, shipments, shipment_items, routes), which are left
-- untouched so the existing app keeps working.
--
-- Security model
--   * Every table has row-level security. Members see only their organisation,
--     and site-scoped members see only their sites' stock and transfers.
--   * Clients can READ (through RLS) but never write tables directly: insert,
--     update and delete are revoked from anon and authenticated.
--   * Every change goes through a SECURITY DEFINER function below. Each one runs
--     as a single transaction: it authenticates the caller, checks role and site,
--     locks affected rows in a fixed order, rejects stale versions, enforces the
--     stock rules, writes movements + balances + line state + the operation
--     record together, and rolls everything back on any error.
--   * Operations are idempotent by client operation id. Repeating an identical
--     request returns the original result; reusing an id with a different
--     payload (or by a different user) is rejected with OPERATION_MISMATCH.
--   * Stock movements, receipts and operation records are append-only.
--
-- Errors are raised with a stable code as the message (e.g. VERSION_CONFLICT,
-- OVER_RECEIPT, FORBIDDEN) so the client can map them to UI text.
-- ============================================================================

-- ---------------------------------------------------------------- tables ----

create table public.org (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now()
);

create table public.membership (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.org(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','coordinator','storekeeper','receiver','reviewer','driver')),
  site_id uuid,                            -- null = all sites in the organisation
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index membership_unique on public.membership (org_id, user_id, role, coalesce(site_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index membership_user on public.membership (user_id) where active;

create table public.site (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.org(id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  kind text not null check (kind in ('store','clinic','checkpoint','field')),
  archived boolean not null default false,
  unique (org_id, name)
);
alter table public.membership
  add constraint membership_site_fk foreign key (site_id) references public.site(id) on delete cascade;

create table public.product (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.org(id) on delete cascade,
  sku text not null check (btrim(sku) <> ''),
  name text not null,
  unit text not null check (btrim(unit) <> ''),
  unique (org_id, sku)
);

create table public.lot (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.org(id) on delete cascade,
  product_id uuid not null references public.product(id) on delete cascade,
  code text not null check (btrim(code) <> ''),
  expiry date,
  unique (product_id, code)
);

-- Current confirmed stock per site and lot. Changed only by the functions below.
create table public.stock_balance (
  org_id uuid not null references public.org(id) on delete cascade,
  site_id uuid not null references public.site(id),
  lot_id uuid not null references public.lot(id),
  usable integer not null default 0 check (usable >= 0),
  held integer not null default 0 check (held >= 0),
  version integer not null default 0,
  primary key (site_id, lot_id)
);

create table public.transfer (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.org(id) on delete cascade,
  reference text not null check (btrim(reference) <> ''),
  from_site uuid not null references public.site(id),
  to_site uuid not null references public.site(id),
  status text not null default 'pending'
    check (status in ('pending','dispatched','receiving','closed','cancelled')),
  version integer not null default 0,
  due_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  dispatched_at timestamptz,
  dispatched_by uuid references auth.users(id),
  check (from_site <> to_site),
  unique (org_id, reference)
);

-- One product lot on a transfer, with its custody buckets. The two CHECKs are
-- the stock equations from the build brief (section 8.1) enforced by Postgres.
create table public.transfer_line (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references public.transfer(id) on delete cascade,
  org_id uuid not null references public.org(id) on delete cascade,
  lot_id uuid not null references public.lot(id),
  planned integer not null check (planned > 0),
  dispatched integer not null default 0 check (dispatched >= 0),
  in_transit integer not null default 0 check (in_transit >= 0),
  outstanding integer not null default 0 check (outstanding >= 0),
  accepted integer not null default 0 check (accepted >= 0),
  damaged integer not null default 0 check (damaged >= 0),   -- held at intake (history)
  held integer not null default 0 check (held >= 0),         -- still on hold now
  released integer not null default 0 check (released >= 0),
  disposed integer not null default 0 check (disposed >= 0),
  shortage integer not null default 0 check (shortage >= 0),
  unique (transfer_id, lot_id),
  check (dispatched in (0, planned)),
  check (dispatched = in_transit + outstanding + accepted + damaged + shortage),
  check (damaged = held + released + disposed)
);

create table public.receipt (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.org(id) on delete cascade,
  transfer_id uuid not null references public.transfer(id) on delete cascade,
  occurred_at timestamptz not null,          -- when it was physically counted
  recorded_at timestamptz not null default now(),  -- when the server committed it
  received_by uuid not null references auth.users(id),
  operation_id text not null
);

create table public.receipt_line (
  receipt_id uuid not null references public.receipt(id) on delete cascade,
  transfer_line_id uuid not null references public.transfer_line(id) on delete cascade,
  accepted integer not null check (accepted >= 0),
  held integer not null check (held >= 0),
  primary key (receipt_id, transfer_line_id),
  check (accepted + held > 0)
);

-- Append-only ledger of every quantity that moved between custody buckets.
create table public.stock_movement (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.org(id) on delete cascade,
  kind text not null check (kind in ('opening','dispatch','receive','shortage','release','dispose')),
  transfer_id uuid references public.transfer(id),
  transfer_line_id uuid references public.transfer_line(id),
  lot_id uuid not null references public.lot(id),
  site_id uuid references public.site(id),
  from_bucket text not null check (from_bucket in ('external','usable','held','in_transit','outstanding')),
  to_bucket text not null check (to_bucket in ('usable','held','in_transit','outstanding','shortage','disposed')),
  quantity integer not null check (quantity > 0),
  actor uuid not null references auth.users(id),
  reason text,
  operation_id text not null,
  event_at timestamptz not null,
  recorded_at timestamptz not null default now()
);
create index stock_movement_transfer on public.stock_movement (transfer_id);

-- One row per committed client operation, for idempotent replay.
create table public.client_operation (
  operation_id text primary key check (btrim(operation_id) <> '' and length(operation_id) <= 200),
  org_id uuid not null references public.org(id) on delete cascade,
  actor uuid not null references auth.users(id),
  command text not null,
  payload_hash text not null,
  result jsonb not null,
  committed_at timestamptz not null default now()
);

-- ------------------------------------------------- append-only enforcement ---

create function public.app_append_only() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'APPEND_ONLY' using detail = tg_table_name || ' rows cannot be changed or deleted; post a compensating entry.';
end $$;

create trigger stock_movement_append_only before update or delete on public.stock_movement
  for each row execute function public.app_append_only();
create trigger receipt_append_only before update or delete on public.receipt
  for each row execute function public.app_append_only();
create trigger receipt_line_append_only before update or delete on public.receipt_line
  for each row execute function public.app_append_only();
create trigger client_operation_append_only before update or delete on public.client_operation
  for each row execute function public.app_append_only();

-- ------------------------------------------------------- access helpers ----

create function public.app_actor() returns uuid
language plpgsql stable set search_path = public, pg_temp as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'NOT_AUTHENTICATED'; end if;
  return v;
end $$;

-- True if the caller has an active membership in p_org with one of p_roles that
-- covers p_site (an org-wide membership covers every site).
create function public.app_has_role(p_org uuid, p_roles text[], p_site uuid default null) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.membership m
    where m.org_id = p_org and m.user_id = auth.uid() and m.active
      and m.role = any (p_roles)
      and (m.site_id is null or p_site is null or m.site_id = p_site)
  )
$$;

create function public.app_is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.membership m where m.org_id = p_org and m.user_id = auth.uid() and m.active)
$$;

create function public.app_can_see_site(p_org uuid, p_site uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.membership m
    where m.org_id = p_org and m.user_id = auth.uid() and m.active
      and (m.site_id is null or m.site_id = p_site)
  )
$$;

create function public.app_can_see_transfer(p_transfer uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.transfer t
    where t.id = p_transfer
      and (public.app_can_see_site(t.org_id, t.from_site) or public.app_can_see_site(t.org_id, t.to_site))
  )
$$;

-- ------------------------------------------------------ command helpers ----

-- Parse a JSON whole number of units (0 or more). Rejects strings, decimals,
-- negatives, exponents beyond int range, and missing values.
create function public.app_whole(v jsonb) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare n numeric;
begin
  if v is null or jsonb_typeof(v) <> 'number' then raise exception 'INVALID_QUANTITY'; end if;
  n := (v #>> '{}')::numeric;
  if n <> trunc(n) or n < 0 or n > 2147483647 then raise exception 'INVALID_QUANTITY'; end if;
  return n::integer;
end $$;

create function public.app_uuid(v text) returns uuid
language plpgsql immutable set search_path = public, pg_temp as $$
begin
  return v::uuid;
exception when others then
  raise exception 'INVALID_ID';
end $$;

-- Event times may not be in the future (2 min clock allowance) or before p_not_before.
create function public.app_check_time(p_event_at timestamptz, p_not_before timestamptz) returns void
language plpgsql stable set search_path = public, pg_temp as $$
begin
  if p_event_at is null or p_event_at > now() + interval '2 minutes'
     or (p_not_before is not null and p_event_at < p_not_before) then
    raise exception 'INVALID_TIME';
  end if;
end $$;

-- Start an idempotent operation. Serialises concurrent calls with the same id.
-- Returns the stored result (flagged replayed) if this exact operation already
-- committed; raises OPERATION_MISMATCH if the id was used differently; returns
-- null if the caller should proceed.
create function public.app_begin_operation(p_operation_id text, p_command text, p_payload jsonb) returns jsonb
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_actor uuid := public.app_actor();
  v_prior public.client_operation;
begin
  if p_operation_id is null or btrim(p_operation_id) = '' or length(p_operation_id) > 200 then
    raise exception 'INVALID_OPERATION_ID';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('aidops-op:' || p_operation_id, 0));
  select * into v_prior from public.client_operation where operation_id = p_operation_id;
  if found then
    if v_prior.actor <> v_actor or v_prior.command <> p_command
       or v_prior.payload_hash <> md5(p_command || ':' || p_payload::text) then
      raise exception 'OPERATION_MISMATCH';
    end if;
    return v_prior.result || jsonb_build_object('replayed', true);
  end if;
  return null;
end $$;

create function public.app_finish_operation(p_operation_id text, p_org uuid, p_command text, p_payload jsonb, p_result jsonb)
returns jsonb
language plpgsql volatile set search_path = public, pg_temp as $$
begin
  insert into public.client_operation (operation_id, org_id, actor, command, payload_hash, result)
  values (p_operation_id, p_org, public.app_actor(), p_command, md5(p_command || ':' || p_payload::text), p_result);
  return p_result || jsonb_build_object('replayed', false);
end $$;

create function public.app_transfer_snapshot(p_transfer uuid) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'transfer', to_jsonb(t) - 'created_by' - 'dispatched_by',
    'lines', coalesce((
      select jsonb_agg(to_jsonb(l) - 'org_id' order by l.id) from public.transfer_line l where l.transfer_id = t.id
    ), '[]'::jsonb)
  )
  from public.transfer t where t.id = p_transfer
$$;

-- Recompute a dispatched transfer's status from its lines.
create function public.app_refresh_status(p_transfer uuid) returns void
language plpgsql volatile set search_path = public, pg_temp as $$
begin
  update public.transfer t set status = case
      when not exists (select 1 from public.transfer_line l where l.transfer_id = t.id
                       and (l.in_transit > 0 or l.outstanding > 0 or l.held > 0)) then 'closed'
      when exists (select 1 from public.receipt r where r.transfer_id = t.id) then 'receiving'
      else 'dispatched' end
  where t.id = p_transfer and t.status in ('dispatched','receiving');
end $$;

-- Lock a transfer, check the caller's expected version and return the row.
create function public.app_lock_transfer(p_transfer uuid, p_expected_version integer) returns public.transfer
language plpgsql volatile set search_path = public, pg_temp as $$
declare v public.transfer;
begin
  select * into v from public.transfer where id = p_transfer for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_expected_version is null or v.version <> p_expected_version then raise exception 'VERSION_CONFLICT'; end if;
  return v;
end $$;

-- Segregation of duties: whoever recorded a receipt on this transfer may not
-- approve its shortage, release or disposal.
create function public.app_require_independent_approver(p_transfer uuid) returns void
language plpgsql stable set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.receipt r where r.transfer_id = p_transfer and r.received_by = auth.uid()) then
    raise exception 'SELF_APPROVAL';
  end if;
end $$;

-- ------------------------------------------------------ public commands ----

-- Self-service onboarding: create an organisation; the caller becomes its admin.
create function public.create_organisation(p_name text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_actor uuid := public.app_actor(); v_org uuid;
begin
  insert into public.org (name) values (p_name) returning id into v_org;
  insert into public.membership (org_id, user_id, role) values (v_org, v_actor, 'admin');
  return v_org;
end $$;

-- Admins grant, change or disable memberships. Role is never self-assigned at sign-up.
create function public.set_membership(p_org uuid, p_user uuid, p_role text, p_site uuid, p_active boolean)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  perform public.app_actor();
  if not public.app_has_role(p_org, array['admin']) then raise exception 'FORBIDDEN'; end if;
  if p_user = auth.uid() and p_role = 'admin' and not coalesce(p_active, true) then
    raise exception 'CANNOT_REMOVE_OWN_ADMIN';
  end if;
  if p_site is not null and not exists (select 1 from public.site where id = p_site and org_id = p_org) then
    raise exception 'INVALID_SITE';
  end if;
  insert into public.membership (org_id, user_id, role, site_id, active)
  values (p_org, p_user, p_role, p_site, coalesce(p_active, true))
  on conflict (org_id, user_id, role, coalesce(site_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set active = excluded.active
  returning id into v_id;
  return v_id;
end $$;

create function public.create_site(p_org uuid, p_name text, p_kind text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  perform public.app_actor();
  if not public.app_has_role(p_org, array['admin','coordinator']) then raise exception 'FORBIDDEN'; end if;
  insert into public.site (org_id, name, kind) values (p_org, p_name, p_kind) returning id into v_id;
  return v_id;
end $$;

-- Creates the product if needed and a lot under it; returns the lot id.
create function public.create_lot(p_org uuid, p_sku text, p_product_name text, p_unit text, p_lot_code text, p_expiry date)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_product uuid; v_lot uuid; v_unit text;
begin
  perform public.app_actor();
  if not public.app_has_role(p_org, array['admin','coordinator']) then raise exception 'FORBIDDEN'; end if;
  select id, unit into v_product, v_unit from public.product where org_id = p_org and sku = p_sku;
  if v_product is null then
    insert into public.product (org_id, sku, name, unit) values (p_org, p_sku, coalesce(p_product_name, p_sku), p_unit)
    returning id into v_product;
  elsif v_unit <> p_unit then
    raise exception 'UNIT_MISMATCH';
  end if;
  insert into public.lot (org_id, product_id, code, expiry) values (p_org, v_product, p_lot_code, p_expiry)
  returning id into v_lot;
  return v_lot;
end $$;

-- Record a site's opening stock for a lot, once.
create function public.record_opening_balance(p_operation_id text, p_org uuid, p_site uuid, p_lot uuid,
                                              p_quantity integer, p_event_at timestamptz)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid := public.app_actor();
  v_payload jsonb := jsonb_build_object('org', p_org, 'site', p_site, 'lot', p_lot, 'quantity', p_quantity, 'event_at', p_event_at);
  v_prior jsonb;
begin
  v_prior := public.app_begin_operation(p_operation_id, 'record_opening_balance', v_payload);
  if v_prior is not null then return v_prior; end if;
  if not public.app_has_role(p_org, array['admin']) then raise exception 'FORBIDDEN'; end if;
  if not exists (select 1 from public.site where id = p_site and org_id = p_org)
     or not exists (select 1 from public.lot where id = p_lot and org_id = p_org) then
    raise exception 'INVALID_SITE_OR_LOT';
  end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'INVALID_QUANTITY'; end if;
  perform public.app_check_time(p_event_at, null);
  if exists (select 1 from public.stock_movement where kind = 'opening' and site_id = p_site and lot_id = p_lot) then
    raise exception 'OPENING_EXISTS';
  end if;
  insert into public.stock_balance (org_id, site_id, lot_id, usable) values (p_org, p_site, p_lot, p_quantity)
  on conflict (site_id, lot_id) do update set usable = stock_balance.usable + excluded.usable, version = stock_balance.version + 1;
  insert into public.stock_movement (org_id, kind, lot_id, site_id, from_bucket, to_bucket, quantity, actor, operation_id, event_at)
  values (p_org, 'opening', p_lot, p_site, 'external', 'usable', p_quantity, v_actor, p_operation_id, p_event_at);
  return public.app_finish_operation(p_operation_id, p_org, 'record_opening_balance', v_payload,
    jsonb_build_object('site', p_site, 'lot', p_lot, 'usable', p_quantity));
end $$;

-- Create a pending transfer with all its lines, or nothing at all.
-- p_lines: [{"lot_id": "...", "quantity": 120}, ...]
create function public.create_transfer(p_operation_id text, p_org uuid, p_reference text, p_from uuid, p_to uuid,
                                       p_due_at timestamptz, p_lines jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid := public.app_actor();
  v_payload jsonb := jsonb_build_object('org', p_org, 'reference', p_reference, 'from', p_from, 'to', p_to,
                                        'due_at', p_due_at, 'lines', p_lines);
  v_prior jsonb; v_id uuid; v_line jsonb; v_lot uuid; v_qty integer;
begin
  v_prior := public.app_begin_operation(p_operation_id, 'create_transfer', v_payload);
  if v_prior is not null then return v_prior; end if;
  if not public.app_has_role(p_org, array['admin','coordinator','storekeeper'], p_from) then raise exception 'FORBIDDEN'; end if;
  if p_from is null or p_to is null or p_from = p_to then raise exception 'SAME_SITE'; end if;
  if (select count(*) from public.site where id in (p_from, p_to) and org_id = p_org and not archived) <> 2 then
    raise exception 'INVALID_SITE';
  end if;
  if p_reference is null or btrim(p_reference) = '' then raise exception 'INVALID_REFERENCE'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'NO_LINES';
  end if;

  begin
    insert into public.transfer (org_id, reference, from_site, to_site, due_at, created_by)
    values (p_org, btrim(p_reference), p_from, p_to, p_due_at, v_actor) returning id into v_id;
  exception when unique_violation then
    raise exception 'DUPLICATE_REFERENCE';
  end;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_lot := public.app_uuid(v_line ->> 'lot_id');
    v_qty := public.app_whole(v_line -> 'quantity');
    if v_qty = 0 then raise exception 'INVALID_QUANTITY'; end if;
    if not exists (select 1 from public.lot where id = v_lot and org_id = p_org) then raise exception 'INVALID_LOT'; end if;
    begin
      insert into public.transfer_line (transfer_id, org_id, lot_id, planned) values (v_id, p_org, v_lot, v_qty);
    exception when unique_violation then
      raise exception 'DUPLICATE_LINE';
    end;
  end loop;

  return public.app_finish_operation(p_operation_id, p_org, 'create_transfer', v_payload, public.app_transfer_snapshot(v_id));
end $$;

-- Pending -> dispatched. Moves each line's planned quantity out of origin usable
-- stock into transit. Fails as a whole if any lot is short or expired.
create function public.dispatch_transfer(p_operation_id text, p_transfer uuid, p_expected_version integer,
                                         p_event_at timestamptz)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid := public.app_actor();
  v_payload jsonb := jsonb_build_object('transfer', p_transfer, 'version', p_expected_version, 'event_at', p_event_at);
  v_prior jsonb; v_t public.transfer; v_line record;
begin
  v_prior := public.app_begin_operation(p_operation_id, 'dispatch_transfer', v_payload);
  if v_prior is not null then return v_prior; end if;
  select * into v_t from public.transfer where id = p_transfer;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.app_has_role(v_t.org_id, array['admin','coordinator','storekeeper'], v_t.from_site) then
    raise exception 'FORBIDDEN';
  end if;
  v_t := public.app_lock_transfer(p_transfer, p_expected_version);
  if v_t.status <> 'pending' then raise exception 'ALREADY_DISPATCHED'; end if;
  perform public.app_check_time(p_event_at, v_t.created_at);

  -- Lock origin balances in a fixed order so concurrent dispatches cannot deadlock.
  perform 1 from public.stock_balance b
    where b.site_id = v_t.from_site and b.lot_id in (select lot_id from public.transfer_line where transfer_id = p_transfer)
    order by b.site_id, b.lot_id for update;

  for v_line in
    select l.*, lt.expiry from public.transfer_line l join public.lot lt on lt.id = l.lot_id
    where l.transfer_id = p_transfer order by l.lot_id
  loop
    if v_line.expiry is not null and v_line.expiry < (p_event_at at time zone 'UTC')::date then
      raise exception 'LOT_EXPIRED';
    end if;
    update public.stock_balance set usable = usable - v_line.planned, version = version + 1
      where site_id = v_t.from_site and lot_id = v_line.lot_id and usable >= v_line.planned;
    if not found then raise exception 'INSUFFICIENT_STOCK'; end if;
    update public.transfer_line set dispatched = planned, in_transit = planned where id = v_line.id;
    insert into public.stock_movement (org_id, kind, transfer_id, transfer_line_id, lot_id, site_id,
                                       from_bucket, to_bucket, quantity, actor, operation_id, event_at)
    values (v_t.org_id, 'dispatch', p_transfer, v_line.id, v_line.lot_id, v_t.from_site,
            'usable', 'in_transit', v_line.planned, v_actor, p_operation_id, p_event_at);
  end loop;

  update public.transfer set status = 'dispatched', version = version + 1, dispatched_at = p_event_at, dispatched_by = v_actor
    where id = p_transfer;
  return public.app_finish_operation(p_operation_id, v_t.org_id, 'dispatch_transfer', v_payload, public.app_transfer_snapshot(p_transfer));
end $$;

-- Record a counted receipt at the destination. Lines not included stay in
-- transit. p_lines: [{"line_id": "...", "accepted": 112, "held": 5}, ...]
-- The first count on a line moves any uncounted remainder from transit to
-- outstanding (unconfirmed). Later receipts draw down outstanding.
create function public.receive_transfer(p_operation_id text, p_transfer uuid, p_expected_version integer,
                                        p_event_at timestamptz, p_lines jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid := public.app_actor();
  v_payload jsonb := jsonb_build_object('transfer', p_transfer, 'version', p_expected_version,
                                        'event_at', p_event_at, 'lines', p_lines);
  v_prior jsonb; v_t public.transfer; v_receipt uuid; v_item jsonb;
  v_line public.transfer_line; v_line_id uuid; v_a integer; v_h integer; v_remaining integer; v_first boolean;
begin
  v_prior := public.app_begin_operation(p_operation_id, 'receive_transfer', v_payload);
  if v_prior is not null then return v_prior; end if;
  select * into v_t from public.transfer where id = p_transfer;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.app_has_role(v_t.org_id, array['admin','coordinator','receiver'], v_t.to_site) then
    raise exception 'FORBIDDEN';
  end if;
  v_t := public.app_lock_transfer(p_transfer, p_expected_version);
  if v_t.status not in ('dispatched','receiving') then raise exception 'NO_OPEN_LINE'; end if;
  perform public.app_check_time(p_event_at, v_t.dispatched_at);
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'NO_LINES';
  end if;
  if (select count(distinct x ->> 'line_id') from jsonb_array_elements(p_lines) x) <> jsonb_array_length(p_lines) then
    raise exception 'DUPLICATE_LINE';
  end if;

  -- Make sure destination balance rows exist, then lock them in a fixed order.
  insert into public.stock_balance (org_id, site_id, lot_id)
    select v_t.org_id, v_t.to_site, l.lot_id from public.transfer_line l where l.transfer_id = p_transfer
    on conflict (site_id, lot_id) do nothing;
  perform 1 from public.stock_balance b
    where b.site_id = v_t.to_site and b.lot_id in (select lot_id from public.transfer_line where transfer_id = p_transfer)
    order by b.site_id, b.lot_id for update;

  insert into public.receipt (org_id, transfer_id, occurred_at, received_by, operation_id)
  values (v_t.org_id, p_transfer, p_event_at, v_actor, p_operation_id) returning id into v_receipt;

  for v_item in select * from jsonb_array_elements(p_lines) order by value ->> 'line_id' loop
    v_line_id := public.app_uuid(v_item ->> 'line_id');
    v_a := public.app_whole(v_item -> 'accepted');
    v_h := public.app_whole(v_item -> 'held');
    if v_a + v_h = 0 then raise exception 'INVALID_QUANTITY'; end if;
    select * into v_line from public.transfer_line where id = v_line_id and transfer_id = p_transfer for update;
    if not found then raise exception 'INVALID_LINE'; end if;

    v_first := v_line.in_transit > 0;
    v_remaining := case when v_first then v_line.in_transit else v_line.outstanding end;
    if v_remaining = 0 then raise exception 'NO_OPEN_LINE'; end if;
    if v_a + v_h > v_remaining then raise exception 'OVER_RECEIPT'; end if;

    if v_a > 0 then
      insert into public.stock_movement (org_id, kind, transfer_id, transfer_line_id, lot_id, site_id, from_bucket, to_bucket, quantity, actor, operation_id, event_at)
      values (v_t.org_id, 'receive', p_transfer, v_line.id, v_line.lot_id, v_t.to_site,
              case when v_first then 'in_transit' else 'outstanding' end, 'usable', v_a, v_actor, p_operation_id, p_event_at);
    end if;
    if v_h > 0 then
      insert into public.stock_movement (org_id, kind, transfer_id, transfer_line_id, lot_id, site_id, from_bucket, to_bucket, quantity, actor, operation_id, event_at)
      values (v_t.org_id, 'receive', p_transfer, v_line.id, v_line.lot_id, v_t.to_site,
              case when v_first then 'in_transit' else 'outstanding' end, 'held', v_h, v_actor, p_operation_id, p_event_at);
    end if;
    if v_first and v_remaining - v_a - v_h > 0 then
      insert into public.stock_movement (org_id, kind, transfer_id, transfer_line_id, lot_id, site_id, from_bucket, to_bucket, quantity, actor, operation_id, event_at)
      values (v_t.org_id, 'receive', p_transfer, v_line.id, v_line.lot_id, null,
              'in_transit', 'outstanding', v_remaining - v_a - v_h, v_actor, p_operation_id, p_event_at);
    end if;

    update public.transfer_line set
      in_transit = 0,
      outstanding = v_remaining - v_a - v_h,
      accepted = accepted + v_a,
      damaged = damaged + v_h,
      held = held + v_h
    where id = v_line.id;

    update public.stock_balance set usable = usable + v_a, held = held + v_h, version = version + 1
      where site_id = v_t.to_site and lot_id = v_line.lot_id;

    insert into public.receipt_line (receipt_id, transfer_line_id, accepted, held) values (v_receipt, v_line.id, v_a, v_h);
  end loop;

  update public.transfer set version = version + 1 where id = p_transfer;
  perform public.app_refresh_status(p_transfer);
  return public.app_finish_operation(p_operation_id, v_t.org_id, 'receive_transfer', v_payload, public.app_transfer_snapshot(p_transfer));
end $$;

-- Approve part or all of a line's unconfirmed quantity as a documented shortage.
-- Never increases usable stock. Requires a coordinator who did not count it.
create function public.approve_shortage(p_operation_id text, p_transfer uuid, p_expected_version integer,
                                        p_line uuid, p_quantity integer, p_reason text, p_event_at timestamptz)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid := public.app_actor();
  v_payload jsonb := jsonb_build_object('transfer', p_transfer, 'version', p_expected_version, 'line', p_line,
                                        'quantity', p_quantity, 'reason', p_reason, 'event_at', p_event_at);
  v_prior jsonb; v_t public.transfer; v_line public.transfer_line;
begin
  v_prior := public.app_begin_operation(p_operation_id, 'approve_shortage', v_payload);
  if v_prior is not null then return v_prior; end if;
  select * into v_t from public.transfer where id = p_transfer;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.app_has_role(v_t.org_id, array['admin','coordinator'], v_t.to_site) then raise exception 'FORBIDDEN'; end if;
  perform public.app_require_independent_approver(p_transfer);
  v_t := public.app_lock_transfer(p_transfer, p_expected_version);
  if p_reason is null or btrim(p_reason) = '' then raise exception 'REASON_REQUIRED'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'INVALID_QUANTITY'; end if;
  perform public.app_check_time(p_event_at, v_t.dispatched_at);
  select * into v_line from public.transfer_line where id = p_line and transfer_id = p_transfer for update;
  if not found then raise exception 'INVALID_LINE'; end if;
  if p_quantity > v_line.outstanding then raise exception 'EXCEEDS_OUTSTANDING'; end if;

  update public.transfer_line set outstanding = outstanding - p_quantity, shortage = shortage + p_quantity where id = p_line;
  insert into public.stock_movement (org_id, kind, transfer_id, transfer_line_id, lot_id, site_id, from_bucket, to_bucket, quantity, actor, reason, operation_id, event_at)
  values (v_t.org_id, 'shortage', p_transfer, p_line, v_line.lot_id, null, 'outstanding', 'shortage', p_quantity, v_actor, btrim(p_reason), p_operation_id, p_event_at);

  update public.transfer set version = version + 1 where id = p_transfer;
  perform public.app_refresh_status(p_transfer);
  return public.app_finish_operation(p_operation_id, v_t.org_id, 'approve_shortage', v_payload, public.app_transfer_snapshot(p_transfer));
end $$;

-- Decide held (damaged) stock after inspection: release it to usable, or
-- dispose of it. Requires a reviewer or coordinator who did not count it.
create function public.decide_hold(p_operation_id text, p_transfer uuid, p_expected_version integer,
                                   p_line uuid, p_action text, p_quantity integer, p_reason text, p_event_at timestamptz)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid := public.app_actor();
  v_payload jsonb := jsonb_build_object('transfer', p_transfer, 'version', p_expected_version, 'line', p_line,
                                        'action', p_action, 'quantity', p_quantity, 'reason', p_reason, 'event_at', p_event_at);
  v_prior jsonb; v_t public.transfer; v_line public.transfer_line;
begin
  v_prior := public.app_begin_operation(p_operation_id, 'decide_hold', v_payload);
  if v_prior is not null then return v_prior; end if;
  if p_action not in ('release','dispose') then raise exception 'UNKNOWN_COMMAND'; end if;
  select * into v_t from public.transfer where id = p_transfer;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.app_has_role(v_t.org_id, array['admin','coordinator','reviewer'], v_t.to_site) then raise exception 'FORBIDDEN'; end if;
  perform public.app_require_independent_approver(p_transfer);
  v_t := public.app_lock_transfer(p_transfer, p_expected_version);
  if p_reason is null or btrim(p_reason) = '' then raise exception 'REASON_REQUIRED'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'INVALID_QUANTITY'; end if;
  perform public.app_check_time(p_event_at, v_t.dispatched_at);

  perform 1 from public.stock_balance b
    where b.site_id = v_t.to_site and b.lot_id = (select lot_id from public.transfer_line where id = p_line)
    for update;
  select * into v_line from public.transfer_line where id = p_line and transfer_id = p_transfer for update;
  if not found then raise exception 'INVALID_LINE'; end if;
  if p_quantity > v_line.held then raise exception 'EXCEEDS_HOLD'; end if;

  if p_action = 'release' then
    update public.transfer_line set held = held - p_quantity, released = released + p_quantity where id = p_line;
    update public.stock_balance set held = held - p_quantity, usable = usable + p_quantity, version = version + 1
      where site_id = v_t.to_site and lot_id = v_line.lot_id;
  else
    update public.transfer_line set held = held - p_quantity, disposed = disposed + p_quantity where id = p_line;
    update public.stock_balance set held = held - p_quantity, version = version + 1
      where site_id = v_t.to_site and lot_id = v_line.lot_id;
  end if;
  insert into public.stock_movement (org_id, kind, transfer_id, transfer_line_id, lot_id, site_id, from_bucket, to_bucket, quantity, actor, reason, operation_id, event_at)
  values (v_t.org_id, p_action, p_transfer, p_line, v_line.lot_id, v_t.to_site, 'held',
          case when p_action = 'release' then 'usable' else 'disposed' end, p_quantity, v_actor, btrim(p_reason), p_operation_id, p_event_at);

  update public.transfer set version = version + 1 where id = p_transfer;
  perform public.app_refresh_status(p_transfer);
  return public.app_finish_operation(p_operation_id, v_t.org_id, 'decide_hold', v_payload, public.app_transfer_snapshot(p_transfer));
end $$;

-- Cancel a transfer that has not moved. Dispatched goods need an authorised
-- return workflow instead (not part of this migration).
create function public.cancel_transfer(p_operation_id text, p_transfer uuid, p_expected_version integer, p_reason text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_payload jsonb := jsonb_build_object('transfer', p_transfer, 'version', p_expected_version, 'reason', p_reason);
  v_prior jsonb; v_t public.transfer;
begin
  perform public.app_actor();
  v_prior := public.app_begin_operation(p_operation_id, 'cancel_transfer', v_payload);
  if v_prior is not null then return v_prior; end if;
  select * into v_t from public.transfer where id = p_transfer;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.app_has_role(v_t.org_id, array['admin','coordinator','storekeeper'], v_t.from_site) then raise exception 'FORBIDDEN'; end if;
  v_t := public.app_lock_transfer(p_transfer, p_expected_version);
  if v_t.status <> 'pending' then raise exception 'RETURN_REQUIRED'; end if;
  if p_reason is null or btrim(p_reason) = '' then raise exception 'REASON_REQUIRED'; end if;
  update public.transfer set status = 'cancelled', version = version + 1 where id = p_transfer;
  return public.app_finish_operation(p_operation_id, v_t.org_id, 'cancel_transfer', v_payload, public.app_transfer_snapshot(p_transfer));
end $$;

-- ------------------------------------------------------------------ views ---

-- Open review work, derived from line state so it can never go stale.
create view public.open_cases with (security_invoker = true) as
  select l.org_id, l.transfer_id, t.reference, l.id as line_id, l.lot_id,
         'quantity'::text as kind, l.outstanding as quantity, 'receiving lead / coordinator'::text as owner_role
    from public.transfer_line l join public.transfer t on t.id = l.transfer_id
   where l.outstanding > 0
  union all
  select l.org_id, l.transfer_id, t.reference, l.id, l.lot_id,
         'quality', l.held, 'quality reviewer'
    from public.transfer_line l join public.transfer t on t.id = l.transfer_id
   where l.held > 0;

-- -------------------------------------------------- row-level security -----

alter table public.org enable row level security;
alter table public.membership enable row level security;
alter table public.site enable row level security;
alter table public.product enable row level security;
alter table public.lot enable row level security;
alter table public.stock_balance enable row level security;
alter table public.transfer enable row level security;
alter table public.transfer_line enable row level security;
alter table public.receipt enable row level security;
alter table public.receipt_line enable row level security;
alter table public.stock_movement enable row level security;
alter table public.client_operation enable row level security;

-- Read policies only. There are deliberately no insert/update/delete policies:
-- all writes go through the functions above.
create policy org_read on public.org for select to authenticated using (public.app_is_member(id));
create policy membership_read on public.membership for select to authenticated
  using (user_id = auth.uid() or public.app_has_role(org_id, array['admin']));
create policy site_read on public.site for select to authenticated using (public.app_is_member(org_id));
create policy product_read on public.product for select to authenticated using (public.app_is_member(org_id));
create policy lot_read on public.lot for select to authenticated using (public.app_is_member(org_id));
create policy balance_read on public.stock_balance for select to authenticated using (public.app_can_see_site(org_id, site_id));
create policy transfer_read on public.transfer for select to authenticated
  using (public.app_can_see_site(org_id, from_site) or public.app_can_see_site(org_id, to_site));
create policy transfer_line_read on public.transfer_line for select to authenticated using (public.app_can_see_transfer(transfer_id));
create policy receipt_read on public.receipt for select to authenticated using (public.app_can_see_transfer(transfer_id));
create policy receipt_line_read on public.receipt_line for select to authenticated
  using (exists (select 1 from public.receipt r where r.id = receipt_id and public.app_can_see_transfer(r.transfer_id)));
create policy movement_read on public.stock_movement for select to authenticated
  using ((transfer_id is not null and public.app_can_see_transfer(transfer_id))
         or (transfer_id is null and site_id is not null and public.app_can_see_site(org_id, site_id)));
create policy client_operation_read on public.client_operation for select to authenticated using (actor = auth.uid());

-- ----------------------------------------------------------- privileges ----

-- Defence in depth on top of RLS: browsers may only SELECT, never write.
revoke all on public.org, public.membership, public.site, public.product, public.lot, public.stock_balance,
              public.transfer, public.transfer_line, public.receipt, public.receipt_line, public.stock_movement,
              public.client_operation, public.open_cases
  from anon, authenticated;
grant select on public.org, public.membership, public.site, public.product, public.lot, public.stock_balance,
                public.transfer, public.transfer_line, public.receipt, public.receipt_line, public.stock_movement,
                public.client_operation, public.open_cases
  to authenticated;

-- Internal helpers are not callable from the API at all.
revoke all on function
  public.app_append_only(), public.app_actor(), public.app_whole(jsonb), public.app_uuid(text),
  public.app_check_time(timestamptz, timestamptz), public.app_begin_operation(text, text, jsonb),
  public.app_finish_operation(text, uuid, text, jsonb, jsonb), public.app_transfer_snapshot(uuid),
  public.app_refresh_status(uuid), public.app_lock_transfer(uuid, integer),
  public.app_require_independent_approver(uuid)
  from public, anon, authenticated;

-- RLS helper predicates must stay executable by authenticated (policies call them).
revoke all on function
  public.app_has_role(uuid, text[], uuid), public.app_is_member(uuid),
  public.app_can_see_site(uuid, uuid), public.app_can_see_transfer(uuid)
  from public, anon;
grant execute on function
  public.app_has_role(uuid, text[], uuid), public.app_is_member(uuid),
  public.app_can_see_site(uuid, uuid), public.app_can_see_transfer(uuid)
  to authenticated;

-- Commands: signed-in users only; each checks role and site itself.
revoke all on function
  public.create_organisation(text), public.set_membership(uuid, uuid, text, uuid, boolean),
  public.create_site(uuid, text, text), public.create_lot(uuid, text, text, text, text, date),
  public.record_opening_balance(text, uuid, uuid, uuid, integer, timestamptz),
  public.create_transfer(text, uuid, text, uuid, uuid, timestamptz, jsonb),
  public.dispatch_transfer(text, uuid, integer, timestamptz),
  public.receive_transfer(text, uuid, integer, timestamptz, jsonb),
  public.approve_shortage(text, uuid, integer, uuid, integer, text, timestamptz),
  public.decide_hold(text, uuid, integer, uuid, text, integer, text, timestamptz),
  public.cancel_transfer(text, uuid, integer, text)
  from public, anon;
grant execute on function
  public.create_organisation(text), public.set_membership(uuid, uuid, text, uuid, boolean),
  public.create_site(uuid, text, text), public.create_lot(uuid, text, text, text, text, date),
  public.record_opening_balance(text, uuid, uuid, uuid, integer, timestamptz),
  public.create_transfer(text, uuid, text, uuid, uuid, timestamptz, jsonb),
  public.dispatch_transfer(text, uuid, integer, timestamptz),
  public.receive_transfer(text, uuid, integer, timestamptz, jsonb),
  public.approve_shortage(text, uuid, integer, uuid, integer, text, timestamptz),
  public.decide_hold(text, uuid, integer, uuid, text, integer, text, timestamptz),
  public.cancel_transfer(text, uuid, integer, text)
  to authenticated;
