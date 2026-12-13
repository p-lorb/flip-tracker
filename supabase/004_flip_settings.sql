-- Flip Tracker app settings, shared across devices (e.g. the monthly profit goal).
-- One row per setting: key = setting name, value = its JSON value.
-- Requires public.flip_is_admin() to already exist.

create table if not exists public.flip_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.flip_settings enable row level security;

drop policy if exists "admins manage flip settings" on public.flip_settings;
create policy "admins manage flip settings" on public.flip_settings
  for all to authenticated
  using (public.flip_is_admin())
  with check (public.flip_is_admin());

revoke all on public.flip_settings from anon;
grant select, insert, update, delete on public.flip_settings to authenticated;

-- Default monthly profit goal: ₱1,300
insert into public.flip_settings (key, value)
values ('monthly_goal', '1300'::jsonb)
on conflict (key) do nothing;
