-- Flip Tracker: buyer/meetup details for reserved items, and one photo per item (Dec 16, 2026)
--
-- Adds to flip_items:
--   buyer_name, buyer_contact  who reserved it (private; never exported by the app)
--   meetup_at, meetup_place    when and where (or 'J&T shipping')
--
-- flip_item_stats selects i.*, which Postgres expands when the view is created,
-- so the view is dropped and created again to include the new columns, and its
-- grants are set again (same as the listing_text migration).
--
-- Runs in one transaction: if anything fails, nothing changes.

begin;

alter table public.flip_items
  add column if not exists buyer_name text,
  add column if not exists buyer_contact text,
  add column if not exists meetup_at timestamptz,
  add column if not exists meetup_place text;

-- Photo column: added in the photos step

drop view if exists public.flip_item_stats;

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

revoke all on public.flip_item_stats from anon;
grant select on public.flip_item_stats to authenticated;

-- Photo storage: added in the photos step

commit;

-- Tell the API about the new columns right away
notify pgrst, 'reload schema';
