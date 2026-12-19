# AidOps — implementation status

_Updated 2026-12-19 (UTC). Checklist: `verification/Acceptance_Checklist.csv` — **31 VERIFIED, 16 PARTIAL, 10 BLOCKED** of 57._

## Run it

```bash
npm ci
npm run lint        # 0 errors; blocking in CI
npm test            # 32 unit tests (domain, KPIs, parsing, adapter)
npm run build
# database tests: any throwaway Postgres 15+ superuser connection
PGHOST=... PGPORT=... PGUSER=postgres PGPASSWORD=... npm run test:db   # 22 tests
npm run test:e2e  # browser workflow, 18 checks (Postgres + Playwright)
```

CI runs three jobs: `check` (lint, unit tests, build), `database` (migration + 22 database tests on Postgres 17) and `browser` (the full signed-in workflow in Chromium).

## What changed in this pass

**Reviewer findings (AidOps_Verification_a619bbc.md), all addressed**

1. *On-time-in-full KPI.* Now counts only usable kits available by the deadline, using each receipt's and release's effective event time. Late, held, disposed and missing kits never qualify. The reviewer's five regression tests are in `tests/otif-review.test.js`; four failed before the fix.
2. *Donor printing.* Printing renders only an approved external summary (reference, product group, delivered usable, denominator, caveats) and only after a confirmed receipt. Ledger, sites and history no longer print. A rendered PDF has not yet been inspected (U08 PARTIAL).
3. *Input and decisions.* `parseCount` accepts Arabic-Indic and Persian digits and rejects `1e2`, decimals, signs and separators. Later receipts take explicit accepted/held counts. Every decision shows a before/after preview before confirmation.
4. *Evidence labels.* D02, H09 corrected to PARTIAL. The remote font import is removed (D01). All 12 lint errors fixed and lint is blocking again (R01).

**Database security and safe saving (Phase 2 core)**

`supabase/migrations/20261219014519_operations_core.sql` is additive: the legacy prototype tables are untouched, so the current signed-in app keeps working.

- *Access control.* Row-level security on all 12 tables. Members see only their organisation; site-scoped staff see only their sites. Browsers can read through RLS but cannot insert, update or delete any table. Roles come from admin-managed memberships, never from sign-up.
- *Safe saving.* Create, dispatch, receive, approve shortage, release/dispose and cancel are each one transactional database function. Each authenticates the caller, checks role and site, locks rows in a fixed order, rejects stale versions (`VERSION_CONFLICT`), enforces the stock equations (also as table CHECK constraints), writes movements + balances + line state together, and rolls back fully on any error.
- *Idempotency.* Each command carries a client operation id. A retry after a lost response returns the original result and moves nothing. Reusing an id with different values, or from another user, is refused.
- *Segregation of duties.* Whoever recorded a receipt cannot approve its shortage, release or disposal.
- *Append-only history.* Movements, receipts and operation records cannot be edited or deleted, even by the table owner.
- `src/data/supabaseAdapter.js` calls these functions with fresh operation ids, retries with the same id and payload, maps errors to domain codes, and never substitutes fake data.

Proven by `supabase/tests/db.test.mjs` (22 tests, stable across repeated runs): RLS on every table; anonymous access blocked; direct writes denied; cross-organisation and cross-site isolation; role, site, disabled-membership and self-approval checks; the full 120-kit transfer (152 / 5 / 3, 340 accounted); both resolution paths (160 and 152); replay, mismatch and stale-version handling; atomic multi-line create and receipt rollback; one line received while another stays in transit; two concurrent 80-kit dispatches from 100 (exactly one commits, 20 remain); the same receipt from two connections at once (one commit); append-only ledger; cancel vs return; expired lot blocked.

## Applied to the hosted Aidops project (19 Dec 2026)

The migration was applied to the hosted Aidops Supabase project as version `20261219014519` (memorix was paused to stay within the free plan's two active projects). Verified after applying:

- The live function definitions hash identically to the locally tested migration (`a9653fb7…`).
- RLS is on for all 12 new tables, with 12 read policies.
- Anonymous visitors cannot read stock or call commands; signed-in users cannot insert/update stock or movements directly; internal helpers are not executable from the API.
- Supabase security advisor: 15 "signed-in users can execute SECURITY DEFINER function" warnings, which is the intended design (each command checks role and site itself), and leaked-password protection disabled (an Auth dashboard setting).
- The legacy tables are untouched, so the deployed app behaves as before.

## Signed-in app rebuilt on the operations database

The legacy screens (Dashboard, Inventory, Locations, Shipments, Routes, Reports) and their direct table writes are removed. The signed-in app now reads through row-level security and writes only through the transactional database functions:

- **Onboarding:** a signed-in user without a membership can create an organisation (becoming its admin) or share their user ID to be added. Sign-up never assigns a role.
- **Setup:** sites, products and lots, opening stock (once per site and lot), plus a one-click fictional sample setup.
- **Shipments:** create with lines (origin stock shown; lines reset when the origin changes), dispatch, cancel while pending, count receipts per line (blank by default, Arabic digits accepted, "counted at" kept separate from server confirmation), and decide differences: approve shortage, release or dispose, each with a before/after preview and a required reason. Stale screens get a version conflict and reload; network failures retry with the same operation id.
- **Inventory:** usable and on-hold stock per site and lot, expiry flags, totals per product and unit.
- **Open cases** and a **Dashboard** led by decisions needed, shipments in progress and stock by product, with failed reads shown as unavailable, never as zero.
- **Team:** admins grant, disable and restore roles by user ID.

**Browser test** (`e2e/app.e2e.mjs`, 18 checks, also a CI job): Chromium drives the built app as three users. API calls are answered in-process by running the real queries and database functions on the real migration as the signed-in user with RLS on; only sign-in is simulated. It covers onboarding, sample setup, create → dispatch → receive 112 + 5 (typed in Arabic digits), the counter being blocked from approving, adding a coordinator, shortage approval and disposal to a closed shipment, a failed read with retry, a stale-tab version conflict, phone layout without sideways scroll, and an outsider seeing nothing. The database then shows store 180, clinic 152 and 340 kits accounted for.

Two real bugs found by it and fixed: a receipt entered in the same minute as dispatch was rejected because the default "counted at" dropped the seconds, and the sample-setup confirmation disappeared as soon as sites existed.

## Still open (honest list)

- **Arabic in the signed-in app** (the demo is bilingual); **routes and donor reports** were retired with the legacy screens and are not yet rebuilt.
- **Legacy tables** still exist with their original broad policies. The app no longer uses them; revoking access is a follow-up migration once this is deployed.
- **Durable offline outbox** (B14–B18): IndexedDB queue that survives closing the app, single sender, user isolation. The server side it needs (idempotent replay) is done.
- **Legacy data upgrade** (B02), compensating corrections (B13), return workflow after dispatch, shift acknowledgement (H09), waybill document (D02).
- **Release items** needing a host, devices or people: deep links (R02), rollback rehearsal (R03), browser/keyboard/print inspection (U01–U03, U08), field validation (R05).

## Release decision

The public demo can be shown as a tested, bilingual prototype. The signed-in app runs on the secured database layer and is ready for supervised trials with fictional data. Operational use stays blocked until the signed-in screens use the new commands, the offline outbox exists, and the release checks above are done.
