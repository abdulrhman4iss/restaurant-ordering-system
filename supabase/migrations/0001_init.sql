-- Restaurant Ordering System — Supabase schema
-- Run in Supabase Dashboard -> SQL Editor (once), then run seed.sql.

create extension if not exists pgcrypto;

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  restaurant_name text not null default 'مطعم الذواقة',
  tagline text not null default 'طعم يستاهل التجربة',
  logo_url text not null default '',
  phone text not null default '',
  address text not null default '',
  is_open boolean not null default true,
  announcement text not null default '🔥 عرض اليوم: توصيل مجاني للطلبات فوق ١٠٠ ريال • برجر + بطاطس + مشروب بسعر خاص • اطلب الآن',
  currency text not null default 'ر.س'
);

create table if not exists public.categories (
  id text primary key,
  name text not null,
  sort int not null default 0
);

create table if not exists public.menu_items (
  id text primary key,
  category_id text not null references public.categories(id) on delete cascade,
  name text not null,
  description text not null default '',
  price numeric(10,2) not null check (price >= 0),
  discount_percent numeric(5,2) not null default 0 check (discount_percent >= 0 and discount_percent <= 100),
  image_url text not null default '',
  addons jsonb not null default '[]'::jsonb,
  spice boolean not null default false,
  available boolean not null default true,
  rating numeric(2,1) not null default 5
);

create table if not exists public.delivery_zones (
  id text primary key,
  name text not null,
  fee numeric(10,2) not null default 0,
  min_order numeric(10,2) not null default 0,
  eta_minutes int not null default 30 check (eta_minutes >= 5 and eta_minutes <= 180)
);

create table if not exists public.orders (
  id text primary key,
  code text not null,
  type text not null check (type in ('delivery','pickup')),
  status text not null default 'new'
    check (status in ('new','preparing','ready','on_the_way','delivered','cancelled')),
  customer_name text not null,
  customer_phone text not null,
  address text not null default '',
  zone_id text references public.delivery_zones(id) on delete set null,
  lines jsonb not null default '[]'::jsonb,
  subtotal numeric(10,2) not null default 0,
  delivery_fee numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  payment text not null default 'cash',
  created_at timestamptz not null default now()
);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);

-- Realtime for kitchen/dashboard live updates
alter publication supabase_realtime add table public.orders;

-- Row Level Security
alter table public.settings enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.orders enable row level security;

-- Public (anon): read menu/settings/zones, create orders, read own order by id.
-- NOTE: order read by anon is needed for customer tracking by unguessable id.
-- Tighten later with per-order tokens if desired.
create policy "public read settings" on public.settings for select using (true);
create policy "public read categories" on public.categories for select using (true);
create policy "public read menu" on public.menu_items for select using (true);
create policy "public read zones" on public.delivery_zones for select using (true);
-- orders: server gateway only (service role), no anon access

-- Owner (any authenticated Supabase user you create for the restaurant):
-- full write access. Create the owner in Authentication -> Users, and
-- keep public sign-ups disabled.
create policy "owner write settings" on public.settings for all to authenticated using (true) with check (true);
create policy "owner write categories" on public.categories for all to authenticated using (true) with check (true);
create policy "owner write menu" on public.menu_items for all to authenticated using (true) with check (true);
create policy "owner write zones" on public.delivery_zones for all to authenticated using (true) with check (true);
create policy "owner write orders" on public.orders for update to authenticated using (true) with check (true);
create policy "owner delete orders" on public.orders for delete to authenticated using (true);

-- Storage bucket for menu/logo images (public read, owner write)
insert into storage.buckets (id, name, public) values ('menu-images', 'menu-images', true)
on conflict (id) do nothing;
create policy "public read images" on storage.objects for select
  using (bucket_id = 'menu-images');
create policy "owner write images" on storage.objects for insert to authenticated
  with check (bucket_id = 'menu-images');
create policy "owner update images" on storage.objects for update to authenticated
  using (bucket_id = 'menu-images');
create policy "owner delete images" on storage.objects for delete to authenticated
  using (bucket_id = 'menu-images');

insert into public.settings (id) values (1) on conflict (id) do nothing;

-- Table privileges (RLS policies above still apply)
grant select on public.settings, public.categories, public.menu_items, public.delivery_zones to anon, authenticated;
grant select, insert, update, delete on public.settings, public.categories, public.menu_items, public.delivery_zones, public.orders to authenticated;
