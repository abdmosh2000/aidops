# AidOps

A supply-chain coordination tool for small humanitarian organisations. It tracks stock across sites and moves it with shipments from dispatch to a confirmed receipt. It keeps unconfirmed and damaged stock separate from usable stock until someone with authority decides.

> **Status: working prototype.** The signed-in app runs on a secured database with tested, transactional commands. It is **not** validated for real operations: offline capture is not built and no field testing has been done. Do not enter real inventories, routes, staff or beneficiary records. See [Limitations](#limitations).

## Two ways to try it

**Public demo** (`/demo`): no account, synthetic data, no network calls. One fictional 120-kit transfer, in English and Arabic, with a simulated connection.

**Signed-in app** (`/login`):

1. Create an account, then create an organisation (you become its admin).
2. In **Setup**, choose **Add sample setup**: two fictional sites and 340 hygiene kits.
3. In **Shipments**, create a shipment, dispatch it, and count what arrived.
4. Differences and damaged stock appear under **Open cases**. Whoever counted a delivery can't approve its shortage or disposal, so add a second account as coordinator on the **Team** page to finish the flow.

## Commands

```bash
npm install
npm run dev        # dev server
npm run build      # production build
npm run lint       # eslint (blocking in CI)
npm test           # unit tests: domain, KPIs, parsing, permissions, data layer
npm run test:db    # database tests: needs a throwaway Postgres (PG* env vars)
npm run test:e2e   # browser test of the signed-in app: Postgres + Playwright
```

CI runs four checks on every pull request: lint/unit/build, the database tests on Postgres 17, and the full browser workflow.

## Environment variables

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

The anon key is meant to be public. Protection comes from row-level security and the database functions, not from hiding the key. Copy `.env.example` to `.env`, and never commit `.env`.

## Architecture

| Path | What it does |
|---|---|
| `supabase/migrations/` | Tables, row-level security, and one transactional function per command (create, dispatch, receive, approve shortage, release/dispose, cancel). Additive: the legacy prototype tables are left untouched. |
| `src/data/` | `queries.js`: single-table reads through RLS. `supabaseAdapter.js`: the only write path; retry-safe operation ids, error codes, never fake data. `demoAdapter.js`: in-memory for `/demo`. |
| `src/domain/` | Pure logic: the transfer model, KPIs, quantity parsing, permissions and decision previews, FEFO picking, reorder planning. |
| `src/pages/`, `src/components/` | The signed-in screens: Dashboard, Shipments (list, new, detail), Inventory, Open cases, Setup, Team, Onboarding. |
| `src/demo/` | The public demo. Loaded separately and never imports the Supabase client. |
| `tests/`, `supabase/tests/`, `e2e/` | Unit, database and browser tests. |

## How safety is enforced

- **Access:** members see only their organisation; site staff see only their sites. Browsers cannot write tables directly.
- **Safe saving:** every action is all-or-nothing on the server, checks the record version (a stale screen gets a conflict, not an overwrite), and is idempotent. A retry after a dropped connection never counts twice.
- **Separation of duties:** whoever recorded a receipt cannot approve its shortage, release or disposal.
- **History:** stock movements and receipts are append-only.

## Limitations

- **No offline capture yet.** The signed-in app needs a connection. The demo only simulates offline.
- **English only** in the signed-in app; the demo is English and Arabic.
- **Routes and donor reports** from the first prototype are retired until rebuilt on the new data.
- **Not field-validated.** Figures are facility receipts, not "people reached".

## Next steps

Durable offline outbox (IndexedDB) for counting without a connection, Arabic in the signed-in app, printable waybill and receiving note, shift-handover acknowledgement, and testing with practitioners.
