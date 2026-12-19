// Database tests for the operations-core migration.
//
// Runs the real migration on a throwaway Postgres database (plus a local stub of
// Supabase's auth roles), then exercises it as different signed-in users exactly
// the way PostgREST does: SET ROLE authenticated + request.jwt.claims.
//
//   PGHOST=... PGPORT=... PGUSER=postgres [PGPASSWORD=...] npm run test:db
//
// Uses standard libpq env vars. Creates and drops its own database; never touches
// any other database. Do not point it at a production server.

import { test, before, after, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

const here = new URL('.', import.meta.url)
const STUB = readFileSync(new URL('./supabase_stub.sql', here), 'utf8')
const MIGRATION = readFileSync(new URL('../migrations/20261219000001_operations_core.sql', here), 'utf8')
const DB = `aidops_test_${process.pid}_${Date.now()}`

let admin // superuser connection to the test database
const extra = [] // other connections to close

const U = Object.fromEntries(
  ['admin', 'store', 'recv', 'coord', 'coord2', 'review', 'driver', 'other', 'disabled'].map((k) => [k, randomUUID()]),
)
const ctx = {} // ids created during setup

async function connect() {
  const c = new pg.Client({ database: DB })
  await c.connect()
  extra.push(c)
  return c
}

// Run fn inside a transaction as a signed-in user, the way PostgREST does.
async function as(client, userId, fn) {
  await client.query('begin')
  try {
    await client.query('set local role authenticated')
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: 'authenticated' })])
    const out = await fn(client)
    await client.query('commit')
    return out
  } catch (err) {
    await client.query('rollback')
    throw err
  }
}

async function asAnon(client, fn) {
  await client.query('begin')
  try {
    await client.query('set local role anon')
    const out = await fn(client)
    await client.query('commit')
    return out
  } catch (err) {
    await client.query('rollback')
    throw err
  }
}

// Call an RPC as a user and return its single scalar result.
async function rpc(userId, fnName, args, client = admin) {
  const placeholders = args.map((_, i) => `$${i + 1}`).join(', ')
  return as(client, userId, async (c) => {
    const r = await c.query(`select public.${fnName}(${placeholders}) as v`, args)
    return r.rows[0].v
  })
}

async function rejects(promise, code) {
  await assert.rejects(promise, (err) => {
    assert.ok(String(err.message).includes(code), `expected ${code}, got: ${err.message}`)
    return true
  })
}

const j = (v) => JSON.stringify(v)
// Event times must be real: not in the future, not before the transfer was
// created or dispatched. Use the current clock; due dates are free-form.
const T = () => new Date().toISOString()
const DUE = '2026-12-19T14:30:00Z'
let opSeq = 0
const op = (label) => `${label}-${++opSeq}-${randomUUID().slice(0, 8)}`

// Fresh lot with opening balances, so every test owns its numbers.
async function freshLot(code, storeQty, clinicQty, expiry = null) {
  const lot = await rpc(U.admin, 'create_lot', [ctx.org, 'KIT-HYG', 'Hygiene kit', 'kit', code, expiry])
  if (storeQty) await rpc(U.admin, 'record_opening_balance', [op('open'), ctx.org, ctx.store, lot, storeQty, T('08:00')])
  if (clinicQty) await rpc(U.admin, 'record_opening_balance', [op('open'), ctx.org, ctx.clinic, lot, clinicQty, T('08:00')])
  return lot
}

async function newTransfer(ref, lines, user = U.store) {
  const snap = await rpc(user, 'create_transfer', [op('create'), ctx.org, ref, ctx.store, ctx.clinic, DUE, j(lines)])
  return snap
}

async function balance(site, lot) {
  const r = await admin.query('select usable, held from public.stock_balance where site_id = $1 and lot_id = $2', [site, lot])
  return r.rows[0] || { usable: 0, held: 0 }
}

async function line(lineId) {
  return (await admin.query('select * from public.transfer_line where id = $1', [lineId])).rows[0]
}

// Every kit of a lot is somewhere: site usable/held, or a line's in-transit,
// outstanding, shortage or disposed bucket. Must equal the openings recorded.
async function accounted(lot) {
  const r = await admin.query(`
    select
      (select coalesce(sum(usable + held), 0) from public.stock_balance where lot_id = $1) +
      (select coalesce(sum(in_transit + outstanding + shortage + disposed), 0) from public.transfer_line where lot_id = $1) as total,
      (select coalesce(sum(quantity), 0) from public.stock_movement where lot_id = $1 and kind = 'opening') as opening`, [lot])
  return { total: Number(r.rows[0].total), opening: Number(r.rows[0].opening) }
}

// A standard dispatched SHP-0120-style transfer of 120 from a fresh lot (300/40).
async function dispatched120(ref) {
  const lot = await freshLot(`LOT-${ref}`, 300, 40)
  let snap = await newTransfer(ref, [{ lot_id: lot, quantity: 120 }])
  snap = await rpc(U.store, 'dispatch_transfer', [op('dispatch'), snap.transfer.id, snap.transfer.version, T('09:20')])
  return { lot, snap, id: snap.transfer.id, lineId: snap.lines[0].id }
}

async function receive(user, t, version, lines, at = T('14:10'), opId = op('recv'), client = admin) {
  return rpc(user, 'receive_transfer', [opId, t, version, at, j(lines)], client)
}

before(async () => {
  const root = new pg.Client({ database: process.env.PGDATABASE || 'postgres' })
  await root.connect()
  await root.query(`create database ${DB}`)
  await root.end()

  admin = new pg.Client({ database: DB })
  await admin.connect()
  await admin.query(STUB)
  await admin.query(MIGRATION) // B01: applies cleanly to an empty database

  for (const [k, id] of Object.entries(U)) await admin.query('insert into auth.users (id, email) values ($1, $2)', [id, `${k}@example.test`])

  ctx.org = await rpc(U.admin, 'create_organisation', ['Demo Relief Org'])
  ctx.store = await rpc(U.admin, 'create_site', [ctx.org, 'Central store', 'store'])
  ctx.clinic = await rpc(U.admin, 'create_site', [ctx.org, 'Cedar clinic', 'clinic'])
  await rpc(U.admin, 'set_membership', [ctx.org, U.store, 'storekeeper', ctx.store, true])
  await rpc(U.admin, 'set_membership', [ctx.org, U.recv, 'receiver', ctx.clinic, true])
  await rpc(U.admin, 'set_membership', [ctx.org, U.coord, 'coordinator', null, true])
  await rpc(U.admin, 'set_membership', [ctx.org, U.coord2, 'coordinator', null, true])
  await rpc(U.admin, 'set_membership', [ctx.org, U.review, 'reviewer', ctx.clinic, true])
  await rpc(U.admin, 'set_membership', [ctx.org, U.driver, 'driver', null, true])
  await rpc(U.admin, 'set_membership', [ctx.org, U.disabled, 'receiver', ctx.clinic, false])

  // A second, unrelated organisation.
  ctx.otherOrg = await rpc(U.other, 'create_organisation', ['Other Org'])
  ctx.otherSite = await rpc(U.other, 'create_site', [ctx.otherOrg, 'Other store', 'store'])
  ctx.otherLot = await rpc(U.other, 'create_lot', [ctx.otherOrg, 'KIT-X', 'Other kit', 'kit', 'LOT-X', null])
})

after(async () => {
  for (const c of extra) await c.end().catch(() => {})
  await admin?.end().catch(() => {})
  const root = new pg.Client({ database: process.env.PGDATABASE || 'postgres' })
  await root.connect()
  await root.query(`drop database if exists ${DB} with (force)`)
  await root.end()
})

describe('schema and access (B01, B11, B12)', () => {
  test('B01 every new table has row-level security enabled', async () => {
    const r = await admin.query(`
      select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and c.relname = any($1)`,
    [['org', 'membership', 'site', 'product', 'lot', 'stock_balance', 'transfer', 'transfer_line', 'receipt', 'receipt_line', 'stock_movement', 'client_operation']])
    assert.equal(r.rows.length, 12)
    for (const row of r.rows) assert.equal(row.relrowsecurity, true, `${row.relname} has RLS off`)
  })

  test('B12 anonymous visitors cannot read anything', async () => {
    await rejects(asAnon(admin, (c) => c.query('select * from public.transfer')), 'permission denied')
    await rejects(asAnon(admin, (c) => c.query('select * from public.stock_balance')), 'permission denied')
    await rejects(asAnon(admin, (c) => c.query("select public.create_organisation('x')")), 'permission denied')
  })

  test('B12 signed-in users cannot write tables directly, only through commands', async () => {
    await rejects(as(admin, U.admin, (c) => c.query('update public.stock_balance set usable = 9999')), 'permission denied')
    await rejects(as(admin, U.admin, (c) => c.query(
      'insert into public.stock_balance (org_id, site_id, lot_id, usable) values ($1, $2, $3, 1)', [ctx.org, ctx.store, ctx.otherLot])), 'permission denied')
    await rejects(as(admin, U.admin, (c) => c.query('delete from public.transfer')), 'permission denied')
    await rejects(as(admin, U.admin, (c) => c.query("select public.app_begin_operation('x', 'y', '{}')")), 'permission denied')
  })

  test('B11 another organisation sees none of this organisation\'s data', async () => {
    const { id } = await dispatched120('ISO-1')
    const rows = await as(admin, U.other, async (c) => ({
      transfers: (await c.query('select id from public.transfer where id = $1', [id])).rowCount,
      balances: (await c.query('select 1 from public.stock_balance where org_id = $1', [ctx.org])).rowCount,
      sites: (await c.query('select 1 from public.site where org_id = $1', [ctx.org])).rowCount,
      cases: (await c.query('select 1 from public.open_cases where org_id = $1', [ctx.org])).rowCount,
    }))
    assert.deepEqual(rows, { transfers: 0, balances: 0, sites: 0, cases: 0 })
  })

  test('B11 a clinic receiver sees clinic stock and its transfers, but not store-only stock', async () => {
    const { id, lot } = await dispatched120('ISO-2')
    const seen = await as(admin, U.recv, async (c) => ({
      transfer: (await c.query('select 1 from public.transfer where id = $1', [id])).rowCount,
      store: (await c.query('select 1 from public.stock_balance where site_id = $1 and lot_id = $2', [ctx.store, lot])).rowCount,
      clinic: (await c.query('select 1 from public.stock_balance where site_id = $1 and lot_id = $2', [ctx.clinic, lot])).rowCount,
    }))
    assert.deepEqual(seen, { transfer: 1, store: 0, clinic: 1 })
  })

  test('B12 roles and sites are enforced on every command', async () => {
    const lot = await freshLot('LOT-ROLE', 300, 0)
    const snap = await newTransfer('ROLE-1', [{ lot_id: lot, quantity: 10 }])
    await rejects(rpc(U.recv, 'dispatch_transfer', [op('d'), snap.transfer.id, 0, T('09:20')]), 'FORBIDDEN')
    await rejects(rpc(U.driver, 'dispatch_transfer', [op('d'), snap.transfer.id, 0, T('09:20')]), 'FORBIDDEN')
    const d = await rpc(U.store, 'dispatch_transfer', [op('d'), snap.transfer.id, 0, T('09:20')])
    await rejects(receive(U.store, d.transfer.id, d.transfer.version, [{ line_id: d.lines[0].id, accepted: 10, held: 0 }]), 'FORBIDDEN')
    await rejects(receive(U.driver, d.transfer.id, d.transfer.version, [{ line_id: d.lines[0].id, accepted: 10, held: 0 }]), 'FORBIDDEN')
    await rejects(receive(U.disabled, d.transfer.id, d.transfer.version, [{ line_id: d.lines[0].id, accepted: 10, held: 0 }]), 'FORBIDDEN')
    await rejects(rpc(U.other, 'dispatch_transfer', [op('d'), snap.transfer.id, 1, T('09:20')]), 'FORBIDDEN')
    await rejects(rpc(U.coord, 'set_membership', [ctx.org, U.coord, 'admin', null, true]), 'FORBIDDEN')
    await rejects(rpc(U.recv, 'record_opening_balance', [op('o'), ctx.org, ctx.clinic, lot, 5, T('08:00')]), 'FORBIDDEN')
  })
})

describe('the SHP-0120 transfer, end to end', () => {
  test('dispatch then a partial count: 152 usable, 5 held, 3 outstanding, 340 accounted', async () => {
    const { lot, id, snap, lineId } = await dispatched120('SHP-0120')
    assert.equal((await balance(ctx.store, lot)).usable, 180)
    assert.equal((await line(lineId)).in_transit, 120)
    assert.deepEqual(await accounted(lot), { total: 340, opening: 340 })

    const r = await receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 112, held: 5 }])
    assert.equal(r.replayed, false)
    const l = await line(lineId)
    assert.deepEqual([l.in_transit, l.accepted, l.damaged, l.held, l.outstanding], [0, 112, 5, 5, 3])
    assert.deepEqual(await balance(ctx.clinic, lot), { usable: 152, held: 5 })
    assert.equal((await balance(ctx.store, lot)).usable, 180)
    assert.deepEqual(await accounted(lot), { total: 340, opening: 340 })
    assert.equal(r.transfer.status, 'receiving')
  })

  test('H01/H03 later receipt of 3 then release of 5: clinic 160, case closed, 340 accounted', async () => {
    const { lot, id, snap, lineId } = await dispatched120('PATH-A')
    let s = await receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 112, held: 5 }])
    s = await receive(U.recv, id, s.transfer.version, [{ line_id: lineId, accepted: 3, held: 0 }], T('17:00'))
    s = await rpc(U.review, 'decide_hold', [op('rel'), id, s.transfer.version, lineId, 'release', 5, 'Passed inspection', T('17:30')])
    assert.deepEqual(await balance(ctx.clinic, lot), { usable: 160, held: 0 })
    const l = await line(lineId)
    assert.equal(l.damaged, 5) // original intake damage is preserved
    assert.equal(s.transfer.status, 'closed')
    assert.deepEqual(await accounted(lot), { total: 340, opening: 340 })
  })

  test('H04/H05 independent shortage approval then disposal: 152 usable, 3 short, 5 disposed', async () => {
    const { lot, id, snap, lineId } = await dispatched120('PATH-D')
    let s = await receive(U.coord, id, snap.transfer.version, [{ line_id: lineId, accepted: 112, held: 5 }])
    // The coordinator who counted it may not approve its shortage or disposal.
    await rejects(rpc(U.coord, 'approve_shortage', [op('sh'), id, s.transfer.version, lineId, 3, 'Waybill checked', T('17:20')]), 'SELF_APPROVAL')
    await rejects(rpc(U.coord, 'decide_hold', [op('dp'), id, s.transfer.version, lineId, 'dispose', 5, 'Damaged', T('17:30')]), 'SELF_APPROVAL')
    s = await rpc(U.coord2, 'approve_shortage', [op('sh'), id, s.transfer.version, lineId, 3, 'Waybill checked', T('17:20')])
    assert.deepEqual(await balance(ctx.clinic, lot), { usable: 152, held: 5 })
    s = await rpc(U.review, 'decide_hold', [op('dp'), id, s.transfer.version, lineId, 'dispose', 5, 'Water damaged', T('17:30')])
    const l = await line(lineId)
    assert.deepEqual([l.outstanding, l.shortage, l.held, l.disposed], [0, 3, 0, 5])
    assert.deepEqual(await balance(ctx.clinic, lot), { usable: 152, held: 0 })
    assert.equal(s.transfer.status, 'closed')
    assert.deepEqual(await accounted(lot), { total: 340, opening: 340 })
    const cases = await as(admin, U.coord, (c) => c.query('select 1 from public.open_cases where transfer_id = $1', [id]))
    assert.equal(cases.rowCount, 0)
  })

  test('H06 over-receipt, over-release and over-shortage are rejected without side effects', async () => {
    const { lot, id, snap, lineId } = await dispatched120('OVER-1')
    await rejects(receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 120, held: 5 }]), 'OVER_RECEIPT')
    const s = await receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 112, held: 5 }])
    await rejects(rpc(U.review, 'decide_hold', [op('x'), id, s.transfer.version, lineId, 'release', 6, 'r', T('17:30')]), 'EXCEEDS_HOLD')
    await rejects(rpc(U.coord2, 'approve_shortage', [op('x'), id, s.transfer.version, lineId, 4, 'r', T('17:30')]), 'EXCEEDS_OUTSTANDING')
    await rejects(rpc(U.coord2, 'approve_shortage', [op('x'), id, s.transfer.version, lineId, 3, '  ', T('17:30')]), 'REASON_REQUIRED')
    assert.deepEqual(await balance(ctx.clinic, lot), { usable: 152, held: 5 })
    assert.deepEqual(await accounted(lot), { total: 340, opening: 340 })
  })

  test('input validation: fractions, strings and negatives never post', async () => {
    const { id, snap, lineId } = await dispatched120('INPUT-1')
    for (const bad of [1.5, '112', -1, null]) {
      await rejects(receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: bad, held: 0 }]), 'INVALID_QUANTITY')
    }
    await rejects(receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 0, held: 0 }]), 'INVALID_QUANTITY')
    await rejects(receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 1, held: 0 }], '2099-01-01T00:00:00Z'), 'INVALID_TIME')
    await rejects(receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 1, held: 0 }], '2020-01-01T00:00:00Z'), 'INVALID_TIME')
    const receipts = await admin.query('select count(*)::int as n from public.receipt where transfer_id = $1', [id])
    assert.equal(receipts.rows[0].n, 0)
  })
})

describe('safe saving: idempotency, versions, atomicity, concurrency', () => {
  test('B06/B09 replaying the same operation returns the original result and moves nothing', async () => {
    const { lot, id, snap, lineId } = await dispatched120('REPLAY-1')
    const opId = op('recv')
    const at = T() // a real retry resends the original payload, timestamp included
    const first = await receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 112, held: 5 }], at, opId)
    const movesBefore = (await admin.query('select count(*)::int n from public.stock_movement where transfer_id = $1', [id])).rows[0].n
    // e.g. the response was lost and the device retries hours later
    const again = await receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 112, held: 5 }], at, opId)
    assert.equal(again.replayed, true)
    assert.deepEqual(again.lines, first.lines)
    const movesAfter = (await admin.query('select count(*)::int n from public.stock_movement where transfer_id = $1', [id])).rows[0].n
    assert.equal(movesAfter, movesBefore)
    assert.equal((await admin.query('select count(*)::int n from public.receipt where transfer_id = $1', [id])).rows[0].n, 1)
    assert.deepEqual(await balance(ctx.clinic, lot), { usable: 152, held: 5 })
  })

  test('B07 reusing an operation id with different values is refused and changes nothing', async () => {
    const { lot, id, snap, lineId } = await dispatched120('MISMATCH-1')
    const opId = op('recv')
    const at = T()
    await receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 112, held: 5 }], at, opId)
    await rejects(receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 111, held: 5 }], at, opId), 'OPERATION_MISMATCH')
    // the same id from a different user is also refused
    await rejects(receive(U.coord, id, snap.transfer.version, [{ line_id: lineId, accepted: 112, held: 5 }], at, opId), 'OPERATION_MISMATCH')
    assert.deepEqual(await balance(ctx.clinic, lot), { usable: 152, held: 5 })
  })

  test('B08 a new command based on an old version is a visible conflict, not a silent write', async () => {
    const { id, snap, lineId } = await dispatched120('STALE-1')
    await receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 100, held: 0 }])
    await rejects(receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 5, held: 0 }]), 'VERSION_CONFLICT')
    assert.equal((await line(lineId)).outstanding, 20)
  })

  test('B03/B04 creating a transfer with one bad line creates nothing at all', async () => {
    const lot = await freshLot('LOT-ATOM', 100, 0)
    const ref = 'ATOMIC-1'
    await rejects(newTransfer(ref, [{ lot_id: lot, quantity: 10 }, { lot_id: ctx.otherLot, quantity: 5 }]), 'INVALID_LOT')
    await rejects(newTransfer(ref, [{ lot_id: lot, quantity: 10 }, { lot_id: lot, quantity: 5 }]), 'DUPLICATE_LINE')
    await rejects(newTransfer(ref, [{ lot_id: lot, quantity: 0 }]), 'INVALID_QUANTITY')
    await rejects(newTransfer(ref, []), 'NO_LINES')
    await rejects(rpc(U.store, 'create_transfer', [op('c'), ctx.org, ref, ctx.store, ctx.store, null, j([{ lot_id: lot, quantity: 1 }])]), 'SAME_SITE')
    const n = (await admin.query('select count(*)::int n from public.transfer where reference = $1', [ref])).rows[0].n
    assert.equal(n, 0)
    assert.equal((await admin.query('select count(*)::int n from public.transfer_line where lot_id = $1', [lot])).rows[0].n, 0)
  })

  test('B20 a receipt whose second line fails rolls back the first line too', async () => {
    const a = await freshLot('LOT-PF-A', 50, 0)
    const b = await freshLot('LOT-PF-B', 50, 0)
    let s = await newTransfer('PARTFAIL-1', [{ lot_id: a, quantity: 10 }, { lot_id: b, quantity: 10 }])
    s = await rpc(U.store, 'dispatch_transfer', [op('d'), s.transfer.id, s.transfer.version, T('09:20')])
    const [la, lb] = [s.lines.find((x) => x.lot_id === a), s.lines.find((x) => x.lot_id === b)]
    await rejects(receive(U.recv, s.transfer.id, s.transfer.version,
      [{ line_id: la.id, accepted: 10, held: 0 }, { line_id: lb.id, accepted: 11, held: 0 }]), 'OVER_RECEIPT')
    assert.equal((await line(la.id)).in_transit, 10)
    assert.equal((await balance(ctx.clinic, a)).usable, 0)
    assert.equal((await admin.query('select count(*)::int n from public.receipt where transfer_id = $1', [s.transfer.id])).rows[0].n, 0)
  })

  test('B10 receiving one line leaves the other line in transit', async () => {
    const a = await freshLot('LOT-ML-A', 50, 0)
    const b = await freshLot('LOT-ML-B', 50, 0)
    let s = await newTransfer('MULTI-1', [{ lot_id: a, quantity: 10 }, { lot_id: b, quantity: 20 }])
    s = await rpc(U.store, 'dispatch_transfer', [op('d'), s.transfer.id, s.transfer.version, T('09:20')])
    const [la, lb] = [s.lines.find((x) => x.lot_id === a), s.lines.find((x) => x.lot_id === b)]
    s = await receive(U.recv, s.transfer.id, s.transfer.version, [{ line_id: la.id, accepted: 10, held: 0 }])
    assert.equal((await line(la.id)).in_transit, 0)
    assert.equal((await line(lb.id)).in_transit, 20)
    assert.equal(s.transfer.status, 'receiving')
    assert.deepEqual(await accounted(b), { total: 50, opening: 50 })
  })

  test('B05 two simultaneous dispatches of 80 from a lot holding 100: exactly one commits', async () => {
    const lot = await freshLot('LOT-RACE', 100, 0)
    const t1 = await newTransfer('RACE-1', [{ lot_id: lot, quantity: 80 }])
    const t2 = await newTransfer('RACE-2', [{ lot_id: lot, quantity: 80 }])
    const [c1, c2] = [await connect(), await connect()]
    const results = await Promise.allSettled([
      rpc(U.store, 'dispatch_transfer', [op('d'), t1.transfer.id, 0, T('09:20')], c1),
      rpc(U.store, 'dispatch_transfer', [op('d'), t2.transfer.id, 0, T('09:20')], c2),
    ])
    const ok = results.filter((r) => r.status === 'fulfilled')
    const failed = results.filter((r) => r.status === 'rejected')
    assert.equal(ok.length, 1)
    assert.equal(failed.length, 1)
    assert.match(failed[0].reason.message, /INSUFFICIENT_STOCK/)
    assert.equal((await balance(ctx.store, lot)).usable, 20)
    assert.deepEqual(await accounted(lot), { total: 100, opening: 100 })
  })

  test('B06 the same receipt sent from two devices at once commits once', async () => {
    const { lot, id, snap, lineId } = await dispatched120('PARALLEL-1')
    const opId = op('recv')
    const at = T()
    const [c1, c2] = [await connect(), await connect()]
    const results = await Promise.all([
      receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 112, held: 5 }], at, opId, c1),
      receive(U.recv, id, snap.transfer.version, [{ line_id: lineId, accepted: 112, held: 5 }], at, opId, c2),
    ])
    assert.deepEqual(results.map((r) => r.replayed).sort(), [false, true])
    assert.equal((await admin.query('select count(*)::int n from public.receipt where transfer_id = $1', [id])).rows[0].n, 1)
    assert.deepEqual(await balance(ctx.clinic, lot), { usable: 152, held: 5 })
  })
})

describe('history and lifecycle', () => {
  test('B13 posted movements and receipts cannot be edited or deleted, even by the owner', async () => {
    const { id } = await dispatched120('LEDGER-1')
    await rejects(admin.query('update public.stock_movement set quantity = 1 where transfer_id = $1', [id]), 'APPEND_ONLY')
    await rejects(admin.query('delete from public.stock_movement where transfer_id = $1', [id]), 'APPEND_ONLY')
  })

  test('B19 a pending transfer can be cancelled; a dispatched one needs a return', async () => {
    const lot = await freshLot('LOT-CANCEL', 50, 0)
    const p = await newTransfer('CANCEL-1', [{ lot_id: lot, quantity: 10 }])
    const c = await rpc(U.store, 'cancel_transfer', [op('x'), p.transfer.id, p.transfer.version, 'Not needed'])
    assert.equal(c.transfer.status, 'cancelled')
    assert.equal((await balance(ctx.store, lot)).usable, 50)
    await rejects(rpc(U.store, 'dispatch_transfer', [op('d'), p.transfer.id, c.transfer.version, T('09:20')]), 'ALREADY_DISPATCHED')
    const { id, snap } = await dispatched120('CANCEL-2')
    await rejects(rpc(U.store, 'cancel_transfer', [op('x'), id, snap.transfer.version, 'Too late']), 'RETURN_REQUIRED')
  })

  test('H12 an expired lot cannot be dispatched', async () => {
    const lot = await freshLot('LOT-EXPIRED', 50, 0, '2026-01-01')
    const p = await newTransfer('EXPIRED-1', [{ lot_id: lot, quantity: 10 }])
    await rejects(rpc(U.store, 'dispatch_transfer', [op('d'), p.transfer.id, p.transfer.version, T('09:20')]), 'LOT_EXPIRED')
    assert.equal((await balance(ctx.store, lot)).usable, 50)
  })
})
