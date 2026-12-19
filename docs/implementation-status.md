# AidOps — implementation status

_Evidence report for the final build brief. Updated 2026-12-19 (UTC). Node 22, React 19, Vite 8, React Router 7, Tailwind 3._

This records what was actually built and verified against the 57 acceptance checks in `verification/Acceptance_Checklist.csv`. Summary: **18 VERIFIED, 10 PARTIAL, 29 BLOCKED**. Nothing here was run against a live database, deployed host, real device or real people — those rows are marked BLOCKED with the reason, per the brief's own constraints (disposable local DB only, no live migrations, no deploy, no push to production).

## What a reviewer can run now

```bash
npm install
npm test            # 19 tests pass, incl. the 7,380-case conservation loop
npm run build       # production build; /demo is a separate, Supabase-free chunk
npm run dev         # open /demo (no account, no env vars)
```

Parity with the handoff reference model was confirmed by running `node --test reference/transfer.test.mjs` from the handoff package (8/8 pass) and the ported suite here (`tests/transfer.test.js`).

## Phase 1 — public demonstration · mostly VERIFIED

- **Domain model** (`src/domain/transfer.js`) is a faithful port of the reference: event-sourced, versioned, idempotent, with the exact invariants (accounted = 340; physical + transit + outstanding + shortage = 120; held + released + disposed = damaged; clinic = 40 + accepted + released) and error codes.
- **`/demo`** runs with no credentials. The authenticated app and its Supabase client are lazy-loaded in a separate chunk (`src/App.jsx`); the demo chunk was grep-checked to contain no Supabase client.
- Receive → save-on-device → offline/failed-upload → retry → replay, with balances unchanged until acknowledgement and no double-credit on replay. EN/AR with RTL. Stock ledger always sums to 340.
- **Not done:** the zero-count "no-arrival exception" (D04) is a signed-in workflow; pasted Arabic-Indic digit parsing (D08) is not implemented. Both marked PARTIAL.

## Phase 2 — signed-in reliability · BLOCKED (drafts only)

No disposable Supabase stack is available in this environment and the brief forbids live migrations, so none of B01–B20 could be run. Provided as **unapplied, unverified drafts** for review:

- `supabase/migrations/0001_operations_core.sql` — orgs, memberships, sites, products, lots, balances, shipments, lines, receipts, movements (append-only), cases, and an acknowledged-operations table for idempotency. Draft only.
- `supabase/seed.sql` — fictional local fixtures only.
- RLS and the atomic transfer boundary are described below and in the migration header; they must be authored and verified against a disposable DB before any of B01–B20 can move off BLOCKED.

The data boundary the app will use already exists: `src/data/demoAdapter.js` (in-memory, used by the demo) and `src/data/supabaseAdapter.js` (intended contract; throws until implemented) share one `Adapter` interface (`src/data/types.js`).

## Phase 3 — design / Arabic / print · PARTIAL

Built in the demo and verifiable at the build/code level: responsive layout (320–1440), visible focus rings, real labels, `aria-live` status, RTL via logical properties and `<bdi>` for codes/times, and print CSS that hides controls and prints the operational-vs-external projection. Full keyboard/zoom/print inspection needs a human/browser pass. The authenticated-app screens (dashboard data states, site/route, labels, onboarding) are BLOCKED on Phase 2.

## Phase 4 — humanitarian workflows · mostly VERIFIED

- Later receipt, held intake, release, approve-shortage, disposal, and over-resolution rejection (H01–H06) are all proven in `tests/transfer.test.js` and drivable in the demo. The four headline decision paths reconcile exactly: receive 3 then release 5 → 160; receive 3 then dispose 5 → 155; shortage 3 then release 5 → 157; shortage 3 then dispose 5 → 152 — each keeping store 180 and 340 accounted.
- **FEFO picking** (H07, `src/domain/picking.js`): 50+20, then 40+30 when 10 are held, shortage 10 surfaced; expired excluded, missing expiry routed to review. Tested.
- **Reorder** (H08, `src/domain/replenishment.js`): reorder point 100 and 10 days cover from the sample assumptions; "Insufficient history" with no demand data. Tested.
- **Handover** (H09): first count / current custody / what-changed, snapshot retained. Tested + in demo.
- Reporting/external/route rows (H10–H12) are PARTIAL: projections are correct, but date/site/unit filtering, server-side external generation, and route-observation UI belong to the signed-in app.

## Phase 5 — verification & release · PARTIAL / BLOCKED

- **CI** (R01) VERIFIED: `.github/workflows/ci.yml` runs install/test/build (lint non-blocking pending pre-existing app-screen cleanup). Local logs: 19 tests pass, build succeeds on Node 22.
- Preview/deep-links (R02), update/rollback (R03) BLOCKED on deployment + DB. Field validation (R05) BLOCKED on practitioners.
- **Release decision (R06):** the demo can be shown as a prototype. Staging and operational release remain blocked until Phase 2 (DB, RLS, atomic transfers, real offline) and Phase 5 (deploy, rollback, field validation) are done and verified.

## Honest limitations

The demo is a simulation: in-memory, fixed clock, no persistence, no network. It establishes custody arithmetic and the interaction model — it does not establish real synchronisation, permissions, or delivery to households. Do not enter real inventories, routes, staff or beneficiary records anywhere in this build.
