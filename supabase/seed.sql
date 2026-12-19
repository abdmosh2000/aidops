-- Fictional local fixtures for a disposable development database
-- (`supabase db reset` runs this after the migrations). No real organisations,
-- sites, people, routes or beneficiaries. Never load this into production.
--
-- Memberships and opening balances need real auth users, so they are not seeded.
-- After signing up a test user locally, make them admin with:
--   insert into public.membership (org_id, user_id, role)
--   values ('00000000-0000-4000-8000-0000000000a1', '<your auth user id>', 'admin');
-- then record opening stock through public.record_opening_balance(...).

insert into public.org (id, name) values
  ('00000000-0000-4000-8000-0000000000a1', 'Demo Relief Org')
on conflict (id) do nothing;

insert into public.site (id, org_id, name, kind) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 'Central store', 'store'),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a1', 'Cedar clinic', 'clinic')
on conflict (id) do nothing;

insert into public.product (id, org_id, sku, name, unit) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1', 'KIT-HYG', 'Hygiene kit', 'kit')
on conflict (id) do nothing;

insert into public.lot (id, org_id, product_id, code, expiry) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c1', 'LOT-24A', '2027-12-31')
on conflict (id) do nothing;
