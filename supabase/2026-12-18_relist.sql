-- Flip Tracker: relisting support (Dec 18, 2026)
--
-- Adds repost tracking and preserves the first listing date. The stats view is
-- recreated with the same columns and security_invoker setting, plus the new
-- item columns. The backfill only fills first_listed_at for currently listed
-- items where it is still null.

begin;

alter table public.flip_items
  add column if not exists repost_count integer not null default 0,
  add column if not exists first_listed_at timestamptz;

update public.flip_items
set first_listed_at = listed_at
where status = 'listed'
  and first_listed_at is null
  and listed_at is not null;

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

notify pgrst, 'reload schema';
