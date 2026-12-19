// In-memory stand-in for the parts of supabase-js the read queries use:
// from().select().eq().in().order(). It refuses embedded selects like
// "site(name)" or "site!fk(name)", so a query that depends on server-side
// joins fails here instead of in production.
import assert from 'node:assert/strict'
import * as q from '../../src/data/queries.js'

export function fakeSupabase(tables, { fail = {} } = {}) {
  const calls = []
  function from(table) {
    const state = { table, select: '*', filters: [], order: null }
    const api = {
      select(s) {
        if (/[()!]/.test(s)) throw new Error(`embedded select not allowed in tests: ${s}`)
        state.select = s
        return api
      },
      eq(col, val) { state.filters.push((r) => r[col] === val); return api },
      in(col, vals) { state.filters.push((r) => vals.includes(r[col])); return api },
      order(col, opts = {}) { state.order = [col, opts.ascending !== false]; return api },
      then(resolve, reject) {
        calls.push({ table, select: state.select })
        if (fail[table]) return Promise.resolve({ data: null, error: { message: fail[table] } }).then(resolve, reject)
        let rows = (tables[table] || []).filter((r) => state.filters.every((f) => f(r)))
        if (state.order) {
          const [c, asc] = state.order
          rows = [...rows].sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1))
        }
        if (state.select !== '*') {
          const cols = state.select.split(',').map((s) => s.trim())
          rows = rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c]])))
        }
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject)
      },
    }
    return api
  }
  return { from, calls }
}

export async function queriesSelfCheck() {
  const ORG = 'org-1'
  const tables = {
    membership: [
      { id: 'm1', org_id: ORG, user_id: 'u1', role: 'admin', site_id: null, active: true, created_at: '1' },
      { id: 'm2', org_id: 'org-2', user_id: 'u1', role: 'receiver', site_id: 's9', active: false, created_at: '2' },
    ],
    org: [{ id: ORG, name: 'Demo Relief Org' }, { id: 'org-2', name: 'Other' }],
    site: [{ id: 's1', org_id: ORG, name: 'Central store', kind: 'store', archived: false }],
    product: [{ id: 'p1', org_id: ORG, sku: 'KIT-HYG', name: 'Hygiene kit', unit: 'kit' }],
    lot: [{ id: 'l1', org_id: ORG, product_id: 'p1', code: 'LOT-24A', expiry: '2027-12-31' }],
    stock_balance: [{ org_id: ORG, site_id: 's1', lot_id: 'l1', usable: 300, held: 0, version: 1 }],
    transfer: [{ id: 't1', org_id: ORG, reference: 'SHP-1', status: 'pending', version: 0, from_site: 's1', to_site: 's2', created_at: '2026' }],
    transfer_line: [{ id: 'tl1', transfer_id: 't1', lot_id: 'l1', planned: 120 }],
    receipt: [],
    stock_movement: [],
    open_cases: [],
  }
  const sb = fakeSupabase(tables)

  const ms = await q.loadMemberships(sb, 'u1')
  assert.equal(ms.ok, true)
  assert.deepEqual(ms.data.memberships.map((m) => m.org_id), [ORG]) // inactive excluded
  assert.deepEqual(ms.data.orgs.map((o) => o.name), ['Demo Relief Org'])

  const ref = await q.loadReference(sb, ORG)
  assert.deepEqual([ref.data.sites.length, ref.data.products.length, ref.data.lots.length], [1, 1, 1])

  const t = await q.loadTransfer(sb, 't1')
  assert.equal(t.ok, true)
  assert.equal(t.data.lines[0].planned, 120)
  assert.equal((await q.loadTransfer(sb, 'missing')).code, 'NOT_FOUND')

  assert.equal((await q.listBalances(sb, ORG)).data[0].usable, 300)
  assert.equal((await q.listTransfers(sb, ORG)).data.length, 1)
  assert.deepEqual((await q.listLines(sb, [])).data, [])

  // A failed read is reported with a code, never replaced by empty data.
  const broken = fakeSupabase(tables, { fail: { stock_balance: 'permission denied for table stock_balance' } })
  const r = await q.listBalances(broken, ORG)
  assert.deepEqual(r, { ok: false, code: 'FORBIDDEN' })
}
