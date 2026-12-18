# Flip Tracker

A small inventory and profit tracker for my buy-and-sell reselling (mice, PSUs, keyboards, switches).
It runs on the same Supabase project as Lovelyn It and uses the same admin login.

## What it does

- Tracks each item from **Bought → Testing → Listed → Reserved → Sold** (or Kept)
- **Item photos:** one photo per item, shown on the left of its card (tap to see it large).
  Photos are shrunk in the browser (1200 px long side, JPEG) and kept in a private Supabase Storage
  bucket, `flip-photos`, shown through short-lived signed links
- **To do strip** at the top of Inventory: Not tested, Not listed yet, Price drop due, Missing bought date
  and Meetups today. Each chip shows a count and filters the list to those items
- **Reserved buyers and meetups:** reserving an item can save the buyer's name and contact and the
  meetup time and place (or J&T shipping). Reserved cards show the meetup, and a Meetups card lists
  upcoming ones with today's highlighted. Buyer details are cleared if the item goes back without a sale
  and are never put in the CSV export
- **Undo:** status changes (Mark listed, Testing, Reserved, Back to listed, Sold, Undo sale, and status
  changes saved in the item form) show an Undo button in the toast for 6 seconds
- Records the all-in cost of each item, including shipping and pickup fees
- **Bundle buys:** splits one purchase (like a G102 + M185 pair) across items based on expected selling price
- Tracks bought and sold dates (Asia/Manila time) and shows how long each item has been held,
  with an in-stock chip that turns yellow at 14 days and red after 30
- Flags listings with no sale or price change for 7+ days so I know when to drop the price
- **Monthly profit goal:** a progress bar on Inventory and the Dashboard, e.g. "₱395 of ₱1,300 · 30%".
  The goal is saved in Supabase (`flip_settings`), so it's the same on phone and PC. Default ₱1,300
- A short "+₱395 profit" pop when an item is marked sold (it stays still if the device asks for reduced motion)
- **Saved listings:** each item has a Listing box for its full Marketplace/Carousell post;
  **Copy listing** copies it exactly as written (the button only shows when there's a saved listing)
- **Relisting:** `repost_count` counts how many times an item was relisted in the app starting Dec 18, 2026;
  reposts from before that date aren't recorded
- **Buy check:** works out the most I should pay for an item, given what it can sell for,
  my target profit and shipping. Typing a name shows **past prices** for similar items (what I paid,
  what they sold for, average days to sell and profit), and **Bought it** opens a new item already
  filled in with the name and price
- Item form dates are also shown in words under each date box (e.g. "Nov 2, 2026")
- Categories show with readable names ("psu" → "Power Supply (PSU)") and conditions are capitalized
- **Withdrawals:** money taken out for myself, and "profit kept" after withdrawals
- Dashboard: cash in this month, capital tied up, cash recovered, total profit, average days held,
  profit per month chart, best flips, capital by category, results by category, and CSV export
- **What sells fast** (Dashboard): each category's average days from bought to sold, days from listed
  to sold, average profit, ROI and profit per day, plus the fastest flips. Tap a category to see every
  sale in it, sortable by fastest, most profit or best ROI. Sales missing a bought or sold date are
  listed separately (with which date is missing) since they can't be counted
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
It creates every table, the `flip_item_stats` view, the `flip_is_admin()` function, RLS policies, grants
and the private `flip-photos` bucket in one transaction. It needs the `admin_users` table from Lovelyn It
to exist first.

The file is structure only, with no data. With no saved goal, the app uses a ₱1,300 monthly goal.

### Updating an existing database

A database set up before Dec 16, 2026 needs these two migrations, run once each in the SQL editor
(either order works; each one rebuilds `flip_item_stats` to pick up the new columns):

- `supabase/2026-12-16_listing_text.sql`: adds `flip_items.listing_text` for saved listings
- `supabase/2026-12-16_reserved_and_photos.sql`: adds the buyer and meetup columns and `photo_path`,
  and creates the private `flip-photos` bucket with admin-only policies

Until they're run the app keeps working: the buyer/meetup and photo features stay hidden, and saving
text in the Listing box shows a message asking for the listing SQL (the rest of the item still saves
once the box is cleared).

## Security

Only users listed in `admin_users` can read or change flip data. This is enforced by RLS policies on
the `flip_` tables and on the `flip-photos` Storage bucket, so the public anon key alone can't see anything.
The schema is in `supabase/flip_tracker_schema.sql`.
