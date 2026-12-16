# Flip Tracker: next steps

## What it is

A small inventory and profit tracker for gadget flips (Bought → Testing → Listed → Reserved → Sold).
It handles bundle buys, item photos, saved listings, buyer and meetup details, a monthly profit goal, withdrawals,
a dashboard (including "What sells fast") and CSV export, and installs on a phone as "Flips".
React + Vite on Supabase. It shares the Lovelyn It project and admin login.

**Run locally:** `npm install`, copy `.env.example` to `.env` and fill in the Supabase URL and anon key, then `npm run dev`.

**Deploy (Cloudflare Workers static assets):** build with `npm run build`, deploy with `npx wrangler deploy`.
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` must be **build** variables.

**Fresh database:** run `supabase/flip_tracker_schema.sql` once. It needs Lovelyn It's `admin_users` table.
**Existing database from before 16 Dec:** run the two `supabase/2026-12-16_*.sql` migrations once each.

## Done recently

### 16 Dec 2026

- **What sells fast** on the Dashboard: per-category days to sell, profit, ROI and profit per day, fastest flips,
  and an expandable, sortable list of each category's sales (days as chips, the 3 fastest in green)
- Sales missing a date are listed with which date is missing ("no bought date" / "no sold date");
  before, a missing sold date was wrongly shown as "no bought date"
- **Past prices** in Buy check for items with a similar name, and **Bought it** to open a prefilled new item
- Readable category names ("Power Supply (PSU)") and capitalized conditions ("Used", "New", "For parts")
- **Saved listings:** a Listing box per item; Copy listing copies it exactly (`2026-12-16_listing_text.sql`)
- Item form dates shown in words under the date boxes
- **To do strip** on Inventory: Not tested, Not listed yet, Price drop due, Missing bought date, Meetups today
- **Reserved buyer and meetup details** and a Meetups card; cleared when an item goes back without a sale,
  never exported
- **Undo** in the toast for status changes (6 seconds)
- **Item photos:** one per item in the private `flip-photos` bucket, an 80px photo on the left of each card
  (64px on very small phones), tap to enlarge (`2026-12-16_reserved_and_photos.sql`)
- `flip_tracker_schema.sql` includes all of the above for fresh setups

### 11–13 Dec 2026

- First version: inventory, bundles, sell dialog, buy check, withdrawals, dashboard, CSV export
- `wrangler.jsonc` for Cloudflare deploys
- Warm dark redesign, app icons and manifest (installable), monthly profit goal (`flip_settings`), "+₱ profit" pop
- Schema file brought up to date with the live database (one transaction, structure only)

## What's left

- [ ] No automated tests yet. The profit and date maths in `src/format.js` are the main thing worth testing
- [ ] No lint setup (`eslint`)
- [ ] "Installable" but there's no service worker, so it doesn't open offline
- [ ] Run `supabase/2026-12-16_listing_text.sql` and `supabase/2026-12-16_reserved_and_photos.sql` on the live
  database if they haven't been yet (until then, buyer details and photos stay hidden)
- [x] ~~Stale comment in `src/App.jsx` about the goal falling back "until flip_settings exists"~~ (removed)
- [ ] `npm audit` shows issues in dev tools only (Vite 5 / esbuild). Upgrading Vite to the latest major fixes them; retest the build
- [x] ~~Undo the last action from the toast~~ (done 16 Dec)
- [x] ~~A photo per item~~ (done 16 Dec)

## Prompts for an AI coding assistant

**1. Tests for the money maths**

> In Flip Tracker (React + Vite), add tests for `src/format.js`, especially `thisMonthStats`, `sellSpeedByCategory`, `missingDateText`, peso formatting and the date helpers that use Asia/Manila time. Use Node's built-in test runner (`node --test`) like my other projects, and add an `npm test` script. Use made-up items, not real sales. Cover month boundaries in Manila time, losses (negative profit) and items with no sale yet. Run the tests and `npm run build`.

**2. Upgrade Vite and add lint**

> In Flip Tracker, upgrade Vite and `@vitejs/plugin-react` to their latest majors to clear the dev-only `npm audit` warnings. Then add ESLint with the React hooks plugin and an `npm run lint` script. Fix what lint finds without changing behaviour, and remove the stale "until flip_settings exists" comment in `src/App.jsx`. Make sure `npm run build` passes and `npx wrangler deploy` still uses `dist/`. Don't touch `.env`.

**3. Open offline**

> In Flip Tracker, add a small service worker so the installed "Flips" app opens without internet. Cache the built app shell and icons, never Supabase API responses. Show a clear "offline, data not loaded" message instead of an empty list. Register it only in production builds, and make sure a new deploy replaces the old cache. Test with `npm run build` and `npm run preview`.
