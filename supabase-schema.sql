-- =============================================
-- AidOps Database Schema
-- Run this in your Supabase SQL Editor
-- =============================================

-- Profiles (extends auth.users)
create table profiles (
  id uuid references auth.users on delete cascade primary key,
  full_name text,
  email text,
  role text default 'staff' check (role in ('admin', 'staff', 'driver')),
  created_at timestamptz default now()
);

-- Locations (warehouses, checkpoints, distribution points)
create table locations (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  type text default 'warehouse' check (type in ('warehouse', 'checkpoint', 'distribution_point', 'field_base')),
  address text,
  notes text,
  created_at timestamptz default now()
);

-- Inventory items
create table inventory (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  category text,
  quantity integer default 0,
  unit text default 'units',
  status text default 'ok' check (status in ('ok', 'low', 'critical')),
  location_id uuid references locations(id) on delete set null,
  expiry_date date,
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Shipments
create table shipments (
  id uuid default gen_random_uuid() primary key,
  reference text unique default 'SHP-' || substr(gen_random_uuid()::text, 1, 8),
  from_location_id uuid references locations(id),
  to_location_id uuid references locations(id),
  status text default 'pending' check (status in ('pending', 'in_transit', 'delivered', 'cancelled')),
  driver_id uuid references profiles(id),
  notes text,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz default now()
);

-- Shipment items (which inventory items are in a shipment)
create table shipment_items (
  id uuid default gen_random_uuid() primary key,
  shipment_id uuid references shipments(id) on delete cascade,
  inventory_id uuid references inventory(id),
  quantity integer not null,
  created_at timestamptz default now()
);

-- Route status
create table routes (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  from_location_id uuid references locations(id),
  to_location_id uuid references locations(id),
  status text default 'open' check (status in ('open', 'closed', 'risky')),
  reported_by uuid references profiles(id),
  notes text,
  updated_at timestamptz default now()
);

-- =============================================
-- Row Level Security
-- =============================================

alter table profiles   enable row level security;
alter table locations  enable row level security;
alter table inventory  enable row level security;
alter table shipments  enable row level security;
alter table shipment_items enable row level security;
alter table routes     enable row level security;

-- All authenticated users can read everything
create policy "Auth users read all" on profiles   for select using (auth.role() = 'authenticated');
create policy "Auth users read all" on locations  for select using (auth.role() = 'authenticated');
create policy "Auth users read all" on inventory  for select using (auth.role() = 'authenticated');
create policy "Auth users read all" on shipments  for select using (auth.role() = 'authenticated');
create policy "Auth users read all" on shipment_items for select using (auth.role() = 'authenticated');
create policy "Auth users read all" on routes     for select using (auth.role() = 'authenticated');

-- All authenticated users can insert/update/delete
create policy "Auth users write" on locations  for all using (auth.role() = 'authenticated');
create policy "Auth users write" on inventory  for all using (auth.role() = 'authenticated');
create policy "Auth users write" on shipments  for all using (auth.role() = 'authenticated');
create policy "Auth users write" on shipment_items for all using (auth.role() = 'authenticated');
create policy "Auth users write" on routes     for all using (auth.role() = 'authenticated');

-- =============================================
-- Seed data (optional demo data)
-- =============================================

insert into locations (name, type, address) values
  ('Main Warehouse - Rafah', 'warehouse', 'Rafah, Gaza'),
  ('Checkpoint Alpha', 'checkpoint', 'North Gaza'),
  ('Distribution Point B', 'distribution_point', 'Khan Yunis');
