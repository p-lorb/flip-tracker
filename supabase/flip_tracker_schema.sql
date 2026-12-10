-- Flip Tracker schema (already run on the Lovelyn It Supabase project on 2026-12-10).
-- Kept here for reference and for setting up a fresh project. Do not run it twice.

create table public.flip_lots (
  id uuid primary key default gen_random_uuid(),
  seller text,
  platform text,
  bought_at date not null default current_date,
  item_cost numeric not null default 0,
  shipping_fee numeric not null default 0,
  other_fees numeric not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create table public.flip_items (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid references public.flip_lots(id) on delete set null,
  name text not null,
  brand text,
  category text,
  condition text,
  cost_basis numeric not null default 0,
  status text not null default 'bought'
    check (status in ('bought','testing','listed','reserved','sold','kept')),
  list_price numeric,
  floor_price numeric,
  listed_at timestamptz,
  price_changed_at timestamptz,
  sold_price numeric,
  sell_fees numeric not null default 0,
  sold_at timestamptz,
  sold_on text,
  checks_passed boolean not null default false,
  test_notes text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on public.flip_items (status);
create index on public.flip_items (lot_id);

create or replace function public.flip_touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

create trigger flip_items_touch
before update on public.flip_items
for each row execute function public.flip_touch_updated_at();

create view public.flip_item_stats
with (security_invoker = true) as
select i.*,
  case when i.status = 'sold'
    then i.sold_price - i.sell_fees - i.cost_basis end as profit,
  case when i.sold_at is not null and i.listed_at is not null
    then i.sold_at::date - i.listed_at::date end as days_to_sell,
  case when i.status in ('listed','reserved') and i.listed_at is not null
    then current_date - i.listed_at::date end as days_listed
from public.flip_items i;

alter table public.flip_lots enable row level security;
alter table public.flip_items enable row level security;

create policy "admins manage flip lots" on public.flip_lots
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "admins manage flip items" on public.flip_items
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
