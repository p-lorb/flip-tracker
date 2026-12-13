# Flip Tracker

A small inventory and profit tracker for my buy-and-sell reselling (mice, PSUs, keyboards, switches).
It runs on the same Supabase project as Lovelyn It and uses the same admin login.

## What it does

- Tracks each item from **Bought → Testing → Listed → Reserved → Sold** (or Kept)
- Records the all-in cost of each item, including shipping and pickup fees
- **Bundle buys:** splits one purchase (like a G102 + M185 pair) across items based on expected selling price
- Tracks bought and sold dates (Asia/Manila time) and shows how long each item has been held,
  with an in-stock chip that turns yellow at 14 days and red after 30
- Flags listings with no sale or price change for 7+ days so I know when to drop the price
- **Monthly profit goal:** a progress bar on Inventory and the Dashboard, e.g. "₱395 of ₱1,300 · 30%".
  The goal is saved in Supabase (`flip_settings`), so it's the same on phone and PC. Default ₱1,300
- A short "+₱395 profit" pop when an item is marked sold (it stays still if the device asks for reduced motion)
- **Copy listing:** copies a ready-to-post marketplace listing for an item
- **Buy check:** works out the most I should pay for an item, given what it can sell for,
  my target profit and shipping
- **Withdrawals:** money taken out for myself, and "profit kept" after withdrawals
- Dashboard: cash in this month, capital tied up, cash recovered, total profit, average days held,
  profit per month chart, best flips, capital by category, results by category, and CSV export
- Installable: add it to the phone's home screen and it opens like an app ("Flips")

## Stack

React + Vite, Supabase (PostgreSQL, Auth, Row Level Security), deployed on Cloudflare.
Profit and day counts are calculated in a database view (`flip_item_stats`), not typed in by hand.
Icons from `lucide-react`; the Manrope font is self-hosted through `@fontsource-variable/manrope`.
App icons and the web manifest are in `public/`.

## Run it locally

1. Install packages
   ```
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in the Supabase URL and anon key
   (Supabase > Project Settings > API, same project as Lovelyn It)
3. Start it
   ```
   npm run dev
   ```
4. Log in with the Lovelyn It admin account

## Deploy on Cloudflare

The repo includes `wrangler.jsonc`, which serves the built `dist` folder as static assets on Cloudflare Workers.

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Build variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Vite bakes these in at build time,
  so they must be build variables, not runtime ones.

## Database setup

On a fresh Supabase project, run `supabase/flip_tracker_schema.sql` once in the SQL editor.
It creates every table, the `flip_item_stats` view, the `flip_is_admin()` function, RLS policies and grants
in one transaction. It needs the `admin_users` table from Lovelyn It to exist first.

The file is structure only, with no data. With no saved goal, the app uses a ₱1,300 monthly goal.

## Security

Only users listed in `admin_users` can read or change flip data. This is enforced by RLS policies on
the `flip_` tables, so the public anon key alone can't see anything.
The schema is in `supabase/flip_tracker_schema.sql`.
