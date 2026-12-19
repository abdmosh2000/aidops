-- ============================================================================
-- DRAFT — NOT APPLIED, NOT VERIFIED.  Phase 2 (acceptance checks B01–B20).
--
-- This is a design draft for review only. It has NOT been run against any
-- database. Before use: apply to a DISPOSABLE local Supabase stack, write the
-- RLS policies and the atomic transfer function/RPC, add database tests, and
-- verify B01–B20. Never run this against a linked or production project, and
-- never re-run the legacy bootstrap (supabase-schema.sql) over existing data.
--
-- Scope: the authoritative buckets and rules the domain model encodes, made
-- multi-org / multi-site / multi-line. Movements are append-only; corrections
-- are compensating entries. Idempotency is enforced by a unique operation id.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Organisations and membership (authority comes from membership, not sign-up).
create table org (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table membership (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references org(id) on delete cascade,
  user_id uuid not null,                 -- references auth.users(id)
  role text not null check (role in ('admin','coordinator','receiver','driver','reviewer')),
  active boolean not null default true,
  unique (org_id, user_id)
);

create table site (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references org(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('store','clinic','checkpoint','field')),
  archived boolean not null default false
);

create table product (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references org(id) on delete cascade,
  sku text not null,
  unit text not null,
  unique (org_id, sku)
);

create table lot (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references product(id) on delete cascade,
  code text not null,
  expiry date,                            -- null routes to review on expiry-required picks
  unique (product_id, code)
);

-- Current usable/held balance per site+lot. A stable identity even when lot is
-- unspecified would use a sentinel lot; kept simple here.
create table balance (
  site_id uuid not null references site(id),
  lot_id uuid not null references lot(id),
  usable integer not null default 0 check (usable >= 0),
  held integer not null default 0 check (held >= 0),
  version integer not null default 0,
  primary key (site_id, lot_id)
);

create table shipment (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references org(id) on delete cascade,
  reference text not null,
  from_site uuid not null references site(id),
  to_site uuid not null references site(id),
  status text not null default 'pending'
    check (status in ('pending','dispatched','receiving','closed','cancelled')),
  version integer not null default 0,
  due_at timestamptz,
  dispatched_at timestamptz,
  created_at timestamptz not null default now(),
  check (from_site <> to_site),           -- no same-site transfer
  unique (org_id, reference)
);

create table shipment_line (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references shipment(id) on delete cascade,
  lot_id uuid not null references lot(id),
  dispatched integer not null check (dispatched > 0),
  accepted integer not null default 0,
  held integer not null default 0,
  outstanding integer not null default 0,
  shortage integer not null default 0
);

create table receipt (
  id uuid primary key default gen_random_uuid(),
  shipment_line_id uuid not null references shipment_line(id) on delete cascade,
  accepted integer not null check (accepted >= 0),
  held integer not null check (held >= 0),
  occurred_at timestamptz not null,       -- when it was counted
  acknowledged_at timestamptz not null default now(),
  check (accepted + held > 0)
);

-- Append-only ledger. Corrections are new compensating rows, never edits.
create table movement (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references org(id),
  shipment_line_id uuid references shipment_line(id),
  lot_id uuid not null references lot(id),
  quantity integer not null,
  from_bucket text not null,
  to_bucket text not null,
  actor uuid not null,
  reason text,
  event_at timestamptz not null,
  recorded_at timestamptz not null default now()
);

create table review_case (
  id uuid primary key default gen_random_uuid(),
  shipment_line_id uuid not null references shipment_line(id) on delete cascade,
  kind text not null check (kind in ('quantity','quality')),
  status text not null default 'open' check (status in ('open','resolved')),
  opened_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- Idempotency: one row per committed client operation. A replay returns the
-- stored result; a reused id with a different payload hash is rejected.
create table acknowledged_operation (
  operation_id text not null,
  org_id uuid not null references org(id),
  payload_hash text not null,
  result jsonb not null,
  committed_at timestamptz not null default now(),
  primary key (operation_id, org_id)
);

-- RLS: enable on every table and scope by the caller's active membership
-- (org, site assignment, role). DRAFT — policies still to be written and
-- tested. Enabling RLS without complete policies denies access by default,
-- which is the safe failure.
-- alter table org enable row level security;  -- ... (all tables)

-- Atomic transfer: each command (dispatch/receive/shortage/release/dispose)
-- must run in ONE transaction that validates session+role+org+site, locks the
-- affected balance rows in a deterministic order, rechecks the expected
-- version, writes the movement + balance + line state + acknowledged_operation
-- together, and enforces the same invariants the domain model does. Implement
-- as a SECURITY DEFINER function or an Edge Function with least privilege.
-- DRAFT — not implemented here.
