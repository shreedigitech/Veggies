-- FreshVeggies V7 — Supabase schema, RLS and Realtime
-- Run this entire file in Supabase Dashboard → SQL Editor.
-- NEVER put a service_role key in the website.

create extension if not exists pgcrypto;

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  city text not null default 'Buldhana',
  pincode text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  name text primary key,
  category text not null,
  price numeric(12,2) not null check (price >= 0),
  unit text not null,
  image_url text,
  farmer text,
  active boolean not null default true
);

create table if not exists public.orders (
  id text primary key,
  owner_uid uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  customer jsonb not null,
  slot text not null,
  items jsonb not null,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  delivery numeric(12,2) not null check (delivery >= 0),
  total numeric(12,2) not null check (total >= 0),
  payment_method text not null check (payment_method in ('online','cod')),
  payment_status text not null check (payment_status in ('pending','created','submitted','paid','verified')),
  status text not null check (status in ('placed','confirmed','preparing','dispatched','out_for_delivery','delivered','cancelled')),
  status_history jsonb not null default '[]'::jsonb,
  razorpay_payment_id text,
  razorpay_order_id text,
  payment_verified_at timestamptz,
  payment_verified_by uuid references auth.users(id),
  payment_proof_requested boolean not null default false,
  payment_proof_requested_at timestamptz,
  payment_proof_requested_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  version text not null default 'V7'
);

create index if not exists orders_owner_uid_idx on public.orders(owner_uid);
create index if not exists orders_created_at_idx on public.orders(created_at desc);
create index if not exists orders_status_idx on public.orders(status);

-- Seed catalog matching the current website. Prices are authoritative for validation.
insert into public.products(name,category,price,unit,farmer,active) values
('Tomato','Fresh',40,'kg','Patil Fresh Fields',true),
('Potato','Root',35,'kg','Jadhav Root Farm',true),
('Carrot','Root',60,'kg','Jadhav Root Farm',true),
('Onion','Root',45,'kg','Jadhav Root Farm',true),
('Green Chilli','Fresh',80,'kg','Patil Fresh Fields',true),
('Spinach','Leafy',30,'bunch','Deshmukh Green Farm',true),
('Cabbage','Leafy',35,'kg','Deshmukh Green Farm',true),
('Cauliflower','Special',55,'kg','Deshmukh Green Farm',true),
('Broccoli','Special',120,'kg','Deshmukh Green Farm',true),
('Capsicum','Fresh',90,'kg','Patil Fresh Fields',true),
('Beetroot','Root',65,'kg','Jadhav Root Farm',true),
('Coriander','Herbs',20,'bunch','Deshmukh Green Farm',true),
('Lady Finger','Fresh',70,'kg','Patil Fresh Fields',true),
('Brinjal','Fresh',55,'kg','Patil Fresh Fields',true),
('Bottle Gourd','Fresh',40,'kg','Patil Fresh Fields',true),
('Green Peas','Special',110,'kg','Deshmukh Green Farm',true)
on conflict(name) do update set category=excluded.category,price=excluded.price,unit=excluded.unit,farmer=excluded.farmer,active=excluded.active;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(select 1 from public.admins where user_id = auth.uid());
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated, anon;

create or replace function public.validate_freshveggies_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  p record;
  calc numeric(12,2) := 0;
  qty numeric;
  city text;
  expected_delivery numeric(12,2);
begin
  if NEW.owner_uid <> auth.uid() and not public.is_admin() then
    raise exception 'Invalid order owner';
  end if;

  city := coalesce(NEW.customer->>'city','');
  if city <> 'Buldhana' then raise exception 'Delivery is available only in Buldhana'; end if;

  if NEW.items is null or jsonb_typeof(NEW.items) <> 'array' or jsonb_array_length(NEW.items)=0 then
    raise exception 'Order must contain items';
  end if;

  for item in select value from jsonb_array_elements(NEW.items) loop
    qty := (item->>'qty')::numeric;
    if qty is null or qty <= 0 or qty > 10000 then raise exception 'Invalid quantity'; end if;
    select * into p from public.products where name=item->>'name' and active=true;
    if not found then raise exception 'Invalid or inactive product: %', item->>'name'; end if;
    if abs(coalesce((item->>'price')::numeric,0)-p.price) > 0.009 then
      raise exception 'Product price mismatch for %', p.name;
    end if;
    calc := calc + p.price * qty;
  end loop;

  calc := round(calc,2);
  expected_delivery := case when calc >= 500 then 0 else 30 end;

  if abs(NEW.subtotal-calc)>0.01 then raise exception 'Subtotal mismatch'; end if;
  if abs(NEW.delivery-expected_delivery)>0.01 then raise exception 'Delivery charge mismatch'; end if;
  if abs(NEW.total-(calc+expected_delivery))>0.01 then raise exception 'Total mismatch'; end if;

  if NEW.payment_method='cod' and calc >= 500 then
    raise exception 'COD is not allowed for orders of 500 or more';
  end if;

  -- Browser payment responses are not trusted as verified payments.
  if not public.is_admin() then
    if TG_OP='INSERT' then
      if NEW.status <> 'placed' then raise exception 'New customer orders must start as placed'; end if;
      if NEW.payment_status not in ('pending','created','submitted') then
        raise exception 'Customer cannot mark payment as verified';
      end if;
    end if;
  end if;

  NEW.updated_at := now();
  return NEW;
end;
$$;

drop trigger if exists trg_validate_freshveggies_order on public.orders;
create trigger trg_validate_freshveggies_order
before insert or update on public.orders
for each row execute function public.validate_freshveggies_order();

alter table public.admins enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;

drop policy if exists "admins_read_own" on public.admins;
create policy "admins_read_own" on public.admins for select to authenticated using (user_id=auth.uid());

drop policy if exists "products_public_read" on public.products;
create policy "products_public_read" on public.products for select to anon,authenticated using (active=true);

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using (user_id=auth.uid());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (user_id=auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

drop policy if exists "orders_customer_select" on public.orders;
create policy "orders_customer_select" on public.orders for select to authenticated using (owner_uid=auth.uid() or public.is_admin());

drop policy if exists "orders_customer_insert" on public.orders;
create policy "orders_customer_insert" on public.orders for insert to authenticated with check (owner_uid=auth.uid());

drop policy if exists "orders_admin_update" on public.orders;
create policy "orders_admin_update" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "orders_admin_delete" on public.orders;
create policy "orders_admin_delete" on public.orders for delete to authenticated using (public.is_admin());

-- Realtime: make order INSERT/UPDATE/DELETE events available to the clients.
alter table public.orders replica identity full;
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;

-- Optional: also enable profiles realtime if you later want live profile editing.
-- alter table public.profiles replica identity full;
-- alter publication supabase_realtime add table public.profiles;

-- After creating the manager in Authentication → Users, run:
-- insert into public.admins(user_id,email) values ('MANAGER-USER-UUID','shreedigitech.in@gmail.com');
