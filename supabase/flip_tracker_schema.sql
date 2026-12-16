-- Flip Tracker: complete database schema (structure only, no data).
--
-- Use this to set up the Flip Tracker on a fresh Supabase project.
-- It matches the live database as of Dec 16, 2026 (the original schema plus
-- the dates/days-held, withdrawals, settings, listing_text and reserved/photos migrations).
--
-- Requires: public.admin_users (user_id uuid) from the Lovelyn It project.
-- Only users listed there can read or change any flip_ data or item photos.
-- Item photos use Supabase Storage (a private flip-photos bucket).
--
-- Runs in one transaction: if anything fails, nothing is created.

begin;

-- Admin check -------------------------------------------------------------
-- security definer lets RLS policies check admin_users without giving
-- logged-in users direct read access to that table.
create or replace function public.flip_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = auth.uid()
  );
$$;

revoke all on function public.flip_is_admin() from public, anon;
grant execute on function public.flip_is_admin() to authenticated;

-- Bundle purchases --------------------------------------------------------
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

-- Items -------------------------------------------------------------------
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
  updated_at timestamptz not null default now(),
  bought_at date,
  listing_text text,  -- full marketplace post, copied as written
  -- Reserved: who and when (private to the admin; not exported by the app)
  buyer_name text,
  buyer_contact text,
  meetup_at timestamptz,
  meetup_place text,
  photo_path text  -- file in the private flip-photos bucket
);

create index on public.flip_items (status);
create index on public.flip_items (lot_id);

create or replace function public.flip_touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

create trigger flip_items_touch
before update on public.flip_items
for each row execute function public.flip_touch_updated_at();

-- Computed numbers (profit and day counts, in Philippine time) -------------
create view public.flip_item_stats
with (security_invoker = true) as
select i.*,
  case when i.status = 'sold'
    then i.sold_price - i.sell_fees - i.cost_basis end as profit,
  case when i.status = 'sold' and i.sold_at is not null and i.listed_at is not null
    then (i.sold_at at time zone 'Asia/Manila')::date
       - (i.listed_at at time zone 'Asia/Manila')::date end as days_to_sell,
  case when i.status in ('listed','reserved') and i.listed_at is not null
    then (now() at time zone 'Asia/Manila')::date
       - (i.listed_at at time zone 'Asia/Manila')::date end as days_listed,
  case
    when i.bought_at is null then null
    when i.status = 'sold' then
      case when i.sold_at is not null
        then (i.sold_at at time zone 'Asia/Manila')::date - i.bought_at end
    else (now() at time zone 'Asia/Manila')::date - i.bought_at
  end as days_held
from public.flip_items i;

-- Money taken out of the business -----------------------------------------
create table public.flip_withdrawals (
  id uuid primary key default gen_random_uuid(),
  amount numeric not null check (amount > 0),
  note text,
  taken_at date not null default current_date,
  created_at timestamptz not null default now()
);

-- App settings (e.g. monthly_goal), shared across devices ------------------
-- The app falls back to a ₱1,300 goal when no row exists.
create table public.flip_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Row level security: admin only ------------------------------------------
alter table public.flip_lots enable row level security;
alter table public.flip_items enable row level security;
alter table public.flip_withdrawals enable row level security;
alter table public.flip_settings enable row level security;

create policy "admins manage flip lots" on public.flip_lots
  for all to authenticated
  using ((select public.flip_is_admin()))
  with check ((select public.flip_is_admin()));

create policy "admins manage flip items" on public.flip_items
  for all to authenticated
  using ((select public.flip_is_admin()))
  with check ((select public.flip_is_admin()));

create policy "admins manage withdrawals" on public.flip_withdrawals
  for all to authenticated
  using ((select public.flip_is_admin()))
  with check ((select public.flip_is_admin()));

create policy "admins manage flip settings" on public.flip_settings
  for all to authenticated
  using (public.flip_is_admin())
  with check (public.flip_is_admin());

-- Grants: logged-in users only (RLS still decides which rows) -------------
revoke all on public.flip_lots, public.flip_items, public.flip_withdrawals,
  public.flip_settings, public.flip_item_stats from anon;

grant select, insert, update, delete
  on public.flip_lots, public.flip_items, public.flip_withdrawals, public.flip_settings
  to authenticated;

grant select on public.flip_item_stats to authenticated;

-- Item photos: private Storage bucket, admin only -------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('flip-photos', 'flip-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "flip photos: admins read" on storage.objects
  for select to authenticated
  using (bucket_id = 'flip-photos' and public.flip_is_admin());

create policy "flip photos: admins upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'flip-photos' and public.flip_is_admin());

create policy "flip photos: admins update" on storage.objects
  for update to authenticated
  using (bucket_id = 'flip-photos' and public.flip_is_admin())
  with check (bucket_id = 'flip-photos' and public.flip_is_admin());

create policy "flip photos: admins delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'flip-photos' and public.flip_is_admin());

commit;
