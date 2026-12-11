begin;

create table if not exists public.gc_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table if not exists public.gc_store (
  id integer primary key default 1 check (id = 1),
  name text not null check (char_length(btrim(name)) between 1 and 70),
  tagline text not null default '' check (char_length(tagline) <= 120),
  whatsapp text not null default '' check (whatsapp ~ '^([1-9][0-9]{7,14})?$'),
  phone text not null default '' check (phone ~ '^([1-9][0-9]{7,14})?$'),
  instagram text not null default '' check (instagram ~ '^[A-Za-z0-9._]{0,30}$'),
  address text not null default '' check (char_length(address) <= 220),
  hours text not null default '' check (char_length(hours) <= 180)
);

create table if not exists public.gc_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  category text not null check (category in ('Xiaomi', 'Samsung', 'Apple', 'Motorola', 'Acessórios', 'Outros')),
  description text not null default '' check (char_length(description) <= 600),
  price_cents integer check (price_cents between 0 and 99999999),
  image_path text check (image_path ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$'),
  available boolean not null default true,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.gc_products
add column if not exists stock_quantity integer
constraint gc_products_stock_quantity_check
check (stock_quantity is null or (stock_quantity between 0 and 999999 and available = (stock_quantity > 0)));

alter table public.gc_admins enable row level security;
alter table public.gc_store enable row level security;
alter table public.gc_products enable row level security;

revoke all on public.gc_admins, public.gc_store, public.gc_products from public, anon, authenticated;
grant select on public.gc_admins to authenticated;
grant select on public.gc_store, public.gc_products to anon, authenticated;
grant update on public.gc_store to authenticated;
grant insert, update, delete on public.gc_products to authenticated;

drop policy if exists "GC admin membership" on public.gc_admins;
create policy "GC admin membership" on public.gc_admins for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "GC read store" on public.gc_store;
create policy "GC read store" on public.gc_store for select to anon, authenticated using (true);

drop policy if exists "GC edit store" on public.gc_store;
create policy "GC edit store" on public.gc_store for update to authenticated
using (exists (select 1 from public.gc_admins where user_id = (select auth.uid())))
with check (exists (select 1 from public.gc_admins where user_id = (select auth.uid())));

drop policy if exists "GC read published products" on public.gc_products;
create policy "GC read published products" on public.gc_products for select to anon, authenticated
using (published);

drop policy if exists "GC manage products" on public.gc_products;
create policy "GC manage products" on public.gc_products for all to authenticated
using (exists (select 1 from public.gc_admins where user_id = (select auth.uid())))
with check (exists (select 1 from public.gc_admins where user_id = (select auth.uid())));

insert into public.gc_store (id, name, tagline, instagram)
values (1, 'Geovane Cell', 'Celulares e acessórios para o seu dia a dia.', 'geovane.cell_')
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gc-products', 'gc-products', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "GC upload product photos" on storage.objects;
create policy "GC upload product photos" on storage.objects for insert to authenticated
with check (
  bucket_id = 'gc-products'
  and name ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$'
  and exists (select 1 from public.gc_admins where user_id = (select auth.uid()))
);

commit;
