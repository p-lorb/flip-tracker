# Flip Tracker: next steps

## What it is

A small inventory and profit tracker for gadget flips (Bought → Testing → Listed → Reserved → Sold).
It handles bundle buys, a monthly profit goal, withdrawals, a dashboard and CSV export, and installs on a phone as "Flips".
React + Vite on Supabase. It shares the Lovelyn It project and admin login.

**Run locally:** `npm install`, copy `.env.example` to `.env` and fill in the Supabase URL and anon key, then `npm run dev`.

**Deploy (Cloudflare Workers static assets):** build with `npm run build`, deploy with `npx wrangler deploy`.
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` must be **build** variables.

**Fresh database:** run `supabase/flip_tracker_schema.sql` once. It needs Lovelyn It's `admin_users` table.

## Done recently (11–13 Dec 2026)

- First version: inventory, bundles, sell dialog, buy check, withdrawals, dashboard, CSV export
- `wrangler.jsonc` for Cloudflare deploys
- Warm dark redesign, app icons and manifest (installable), monthly profit goal (`flip_settings`), "+₱ profit" pop
- Schema file brought up to date with the live database (one transaction, structure only)

## What's left

- [ ] No automated tests yet. The profit and date maths in `src/format.js` are the main thing worth testing
- [ ] No lint setup (`eslint`)
- [ ] "Installable" but there's no service worker, so it doesn't open offline
- [ ] Stale comment in `src/App.jsx`: it says the goal falls back "until flip_settings exists", but the table exists now
- [ ] `npm audit` shows issues in dev tools only (Vite 5 / esbuild). Upgrading Vite to the latest major fixes them; retest the build
- [ ] Ideas: undo the last action from the toast, and a photo per item for nicer copied listings

## Prompts for an AI coding assistant

**1. Tests for the money maths**

> In Flip Tracker (React + Vite), add tests for `src/format.js`, especially `thisMonthStats`, peso formatting and the date helpers that use Asia/Manila time. Use Node's built-in test runner (`node --test`) like my other projects, and add an `npm test` script. Use made-up items, not real sales. Cover month boundaries in Manila time, losses (negative profit) and items with no sale yet. Run the tests and `npm run build`.

**2. Upgrade Vite and add lint**

> In Flip Tracker, upgrade Vite and `@vitejs/plugin-react` to their latest majors to clear the dev-only `npm audit` warnings. Then add ESLint with the React hooks plugin and an `npm run lint` script. Fix what lint finds without changing behaviour, and remove the stale "until flip_settings exists" comment in `src/App.jsx`. Make sure `npm run build` passes and `npx wrangler deploy` still uses `dist/`. Don't touch `.env`.

**3. Open offline**

> In Flip Tracker, add a small service worker so the installed "Flips" app opens without internet. Cache the built app shell and icons, never Supabase API responses. Show a clear "offline, data not loaded" message instead of an empty list. Register it only in production builds, and make sure a new deploy replaces the old cache. Test with `npm run build` and `npm run preview`.
