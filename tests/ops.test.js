// Signed-in app helpers: permissions, joins, previews. Pure, no network.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  can, stockByProduct, quantityByUnit, formatQuantities, expiryStatus, lineOpenState,
  previewReceipt, previewDecision, recordedAReceipt, minutesBetween, fromLocalInput, toLocalInput,
  CAN_RECEIVE, CAN_DISPATCH, CAN_APPROVE_SHORTAGE,
} from '../src/domain/ops.js'
import { messageFor } from '../src/domain/messages.js'
import { queriesSelfCheck } from './helpers/fakeSupabase.js'

const STORE = 's-store'
const CLINIC = 's-clinic'

test('can() mirrors the database role rule: org-wide or matching site, active only', () => {
  const receiver = [{ role: 'receiver', site_id: CLINIC, active: true }]
  assert.equal(can(receiver, CAN_RECEIVE, CLINIC), true)
  assert.equal(can(receiver, CAN_RECEIVE, STORE), false)
  assert.equal(can(receiver, CAN_DISPATCH, CLINIC), false)
  const coord = [{ role: 'coordinator', site_id: null, active: true }]
  assert.equal(can(coord, CAN_APPROVE_SHORTAGE, CLINIC), true)
  assert.equal(can([{ role: 'admin', site_id: null, active: false }], CAN_RECEIVE, CLINIC), false)
  assert.equal(can([], CAN_RECEIVE, CLINIC), false)
})

test('stock is grouped by product and unit, never summing unlike units', () => {
  const products = [{ id: 'p1', sku: 'KIT', name: 'Kit', unit: 'kit' }, { id: 'p2', sku: 'RICE', name: 'Rice', unit: 'kg' }]
  const lots = [{ id: 'l1', product_id: 'p1' }, { id: 'l2', product_id: 'p1' }, { id: 'l3', product_id: 'p2' }]
  const balances = [
    { site_id: STORE, lot_id: 'l1', usable: 4, held: 0 },
    { site_id: CLINIC, lot_id: 'l2', usable: 2, held: 1 },
    { site_id: STORE, lot_id: 'l3', usable: 25, held: 0 },
    { site_id: CLINIC, lot_id: 'l3', usable: 0, held: 0 }, // empty site not counted as active
  ]
  const rows = stockByProduct(balances, lots, products)
  assert.deepEqual(rows.map((r) => [r.sku, r.unit, r.usable, r.held, r.sites]), [['KIT', 'kit', 6, 1, 2], ['RICE', 'kg', 25, 0, 1]])
  const q = quantityByUnit([{ lot_id: 'l1', planned: 25 }, { lot_id: 'l3', planned: 6 }],
    { l1: lots[0], l3: lots[2] }, { p1: products[0], p2: products[1] })
  assert.equal(formatQuantities(q), '25 kits · 6 kg')
})

test('expiry status: expired, due soon, ok, unknown', () => {
  const today = new Date('2026-12-19T10:00:00Z')
  assert.equal(expiryStatus('2026-12-18', today), 'expired')
  assert.equal(expiryStatus('2027-01-30', today), 'soon')
  assert.equal(expiryStatus('2027-12-31', today), 'ok')
  assert.equal(expiryStatus(null, today), 'none')
})

const line = (o = {}) => ({ planned: 120, dispatched: 120, in_transit: 120, outstanding: 0, accepted: 0, damaged: 0, held: 0, released: 0, disposed: 0, shortage: 0, ...o })

test('receipt preview matches the server rules: 112 + 5 leaves 3 outstanding', () => {
  const p = previewReceipt(line(), 112, 5)
  assert.equal(p.ok, true)
  assert.deepEqual([p.after.in_transit, p.after.accepted, p.after.held, p.after.outstanding], [0, 112, 5, 3])
  assert.equal(previewReceipt(line(), 120, 5).code, 'OVER_RECEIPT')
  assert.equal(previewReceipt(line(), 0, 0).code, 'INVALID_QUANTITY')
  assert.equal(previewReceipt(line(), 1.5, 0).code, 'INVALID_QUANTITY')
  // a later receipt draws down outstanding
  const later = previewReceipt(p.after, 2, 1)
  assert.deepEqual([later.after.accepted, later.after.held, later.after.outstanding], [114, 6, 0])
})

test('decision previews: shortage, release and dispose stay within limits', () => {
  const counted = line({ in_transit: 0, accepted: 112, damaged: 5, held: 5, outstanding: 3 })
  assert.equal(previewDecision(counted, 'shortage', 3).after.shortage, 3)
  assert.equal(previewDecision(counted, 'shortage', 4).code, 'EXCEEDS_OUTSTANDING')
  assert.equal(previewDecision(counted, 'release', 5).after.released, 5)
  assert.equal(previewDecision(counted, 'dispose', 6).code, 'EXCEEDS_HOLD')
  assert.equal(previewDecision(counted, 'release', 0).code, 'INVALID_QUANTITY')
  assert.equal(lineOpenState(counted), 'outstanding')
  assert.equal(lineOpenState(line({ in_transit: 0, accepted: 120 })), 'done')
})

test('self-approval, timings and date inputs', () => {
  assert.equal(recordedAReceipt([{ received_by: 'u1' }], 'u1'), true)
  assert.equal(recordedAReceipt([{ received_by: 'u1' }], 'u2'), false)
  assert.equal(minutesBetween('2026-12-19T14:10:00Z', '2026-12-19T16:40:00Z'), 150)
  assert.equal(fromLocalInput(''), null)
  assert.equal(fromLocalInput('not a date'), null)
  const now = new Date('2026-12-19T14:10:00')
  assert.equal(fromLocalInput(toLocalInput(now)), now.toISOString())
})

test('every server error code has a message; unknown codes fall back', () => {
  for (const code of ['VERSION_CONFLICT', 'SELF_APPROVAL', 'INSUFFICIENT_STOCK', 'NETWORK', 'FORBIDDEN']) {
    assert.ok(messageFor(code).length > 10)
  }
  assert.equal(messageFor('SOMETHING_NEW'), messageFor('UNEXPECTED'))
})

test('queries use only single-table reads with filters (no fragile embeds)', async () => {
  await queriesSelfCheck()
})
