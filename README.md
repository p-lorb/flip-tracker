# Flip Tracker

A small inventory and profit tracker for my buy-and-sell reselling (mice, PSUs, keyboards, switches).
It runs on the same Supabase project as Lovelyn It and uses the same admin login.

## What it does

- Tracks each item from **Bought → Testing → Listed → Reserved → Sold** (or Kept)
- Records the all-in cost of each item, including shipping and pickup fees
- **Bundle buys:** splits one purchase (like a G102 + M185 pair) across items based on expected selling price
- Flags listings with no sale or price change for 7+ days so I know when to drop the price
- Dashboard: capital tied up, cash recovered, total profit, average days to sell, and results by category

## Stack

React + Vite, Supabase (PostgreSQL, Auth, Row Level Security), deployed on Cloudflare Pages.
Profit and day counts are calculated in a database view (`flip_item_stats`), not typed in by hand.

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

## Deploy on Cloudflare Pages

- Build command: `npm run build`
- Output folder: `dist`
- Environment variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`

## Security

Only users listed in `admin_users` can read or change flip data. This is enforced by RLS policies on
`flip_lots` and `flip_items`, so the public anon key alone can't see anything.
The schema is in `supabase/flip_tracker_schema.sql`.
