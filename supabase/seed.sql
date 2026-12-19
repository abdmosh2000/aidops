-- DRAFT — NOT APPLIED. Fictional local fixtures only, for a disposable dev DB.
-- No real organisations, sites, people, routes or beneficiaries. Do not load
-- against a linked or production project.

-- insert into org (id, name) values
--   ('00000000-0000-0000-0000-0000000000a1', 'Demo Relief Org');

-- insert into site (org_id, name, kind) values
--   ('00000000-0000-0000-0000-0000000000a1', 'Central store', 'store'),
--   ('00000000-0000-0000-0000-0000000000a1', 'Cedar clinic', 'clinic');

-- insert into product (org_id, sku, unit) values
--   ('00000000-0000-0000-0000-0000000000a1', 'KIT-HYG', 'kit');

-- Opening balances mirror the demo scenario: store 300, clinic 40 of LOT-24A.
-- Fill in lot ids after products/lots exist. Left commented until the schema
-- and RLS are verified on a disposable database.
