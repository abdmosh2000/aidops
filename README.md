# AidOps

A lightweight, offline-first prototype for humanitarian supply-chain coordination: it reconciles dispatched, accepted, damaged and unconfirmed stock across sites, and shows how delayed reporting affects delivery figures.

> **Status: prototype.** The interactive demo uses synthetic data and makes no network calls. The authenticated app and its database are **not** verified for real operational data. Do not enter real inventories, routes, staff or beneficiary records. See [Limitations](#limitations).

## Try the demo

The demo runs with **no account and no credentials** at the `/demo` route.

```bash
npm install
npm run dev
# open http://localhost:5173/demo
```

It opens on the receiving screen of a fictional transfer (`SHP-0120`, 120 hygiene kits, Central store → Cedar clinic). You can:

- count a partial delivery (112 usable, 5 damaged) and see the 3-kit gap kept open as *unconfirmed*, never silently lost;
- switch to Arabic (RTL) mid-entry — your values are preserved;
- go offline, save on the device, simulate a failed upload, and retry;
- replay the same acknowledgement and confirm it never double-credits;
- read the stock ledger (the 340-kit accounting check) and an operational vs donor-facing report.

## Quick start

```bash
npm install
npm run dev        # dev server
npm run build      # production build
npm run lint       # eslint
npm test           # pure-domain tests (node --test, no browser/network)
```

## Environment variables

The authenticated app reads these at build time (Vite). The **anon key is a browser-publishable key** and is expected to be visible in the client bundle; real protection comes from database Row-Level Security, not from hiding it. Copy `.env.example` to `.env` and fill in your own values. Never commit `.env`.

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

## Architecture

- **`src/domain/`** — pure, framework-free model of a transfer (`transfer.js`) and its projections (`metrics.js`). This is the single source of truth for the screen, ledger, queue and report. No JSX, storage or network.
- **`src/demo/`** — the isolated `/demo` route: a fixed fictional scenario, bilingual EN/AR UI, and a simulated connection. Imports only the domain model.
- **`src/AuthenticatedApp.jsx`** — the signed-in app (dashboard, inventory, shipments, …). Code-split and loaded lazily, so the demo never pulls in the Supabase client.
- **`tests/`** — `node --test` coverage of the domain model, including the full conservation regression and idempotent acknowledgement.

## Database / migrations

`supabase-schema.sql` is the original bootstrap schema. Treat it as a starting point, not a verified production schema — the reliable-transfers, offline and permissions work is not done yet. Do **not** re-run the bootstrap over a database that already holds data. Future migrations should be additive and reviewed.

## Limitations

- The demo is a **simulation**: in-memory, fixed clock, no persistence, no network.
- Real offline recovery, atomic server-side transfers, and per-organisation/role permissions (Row-Level Security) are **not** implemented or verified.
- The authenticated app requires valid Supabase env vars to run; without them, only `/demo` works.
- Stock figures are kits/site receipts — they are **not** "people reached". Any external publication needs separate review.

## Known issues / next steps

- Tighten Supabase RLS from broad authenticated access to scoped org/site/role rules.
- Make the receipt flow write through an atomic, idempotent server boundary.
- Durable IndexedDB outbox with real replay (currently simulated in the demo).
- Rebuild the authenticated Shipments screen on the shared domain model.
