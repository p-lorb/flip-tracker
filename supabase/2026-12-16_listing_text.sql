-- Flip Tracker: saved listing text per item (Dec 16, 2026)
--
-- Adds flip_items.listing_text: the full Marketplace/Carousell post, copied
-- exactly as written by "Copy listing".
--
-- flip_item_stats selects i.*, and Postgres expands * when a view is created,
-- so the view must be rebuilt to include the new column. It is dropped and
-- created again (not "create or replace") because the new column lands before
-- the computed columns, and its grants are set again.
--
-- Runs in one transaction: if anything fails, nothing changes.

begin;

alter table public.flip_items add column if not exists listing_text text;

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

commit;

-- Tell the API about the new column right away
notify pgrst, 'reload schema';
