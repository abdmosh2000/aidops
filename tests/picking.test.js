// FEFO picking — check H07. Pure logic, no browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import { pickFEFO } from '../src/domain/picking.js'

const day = 24 * 60 * 60 * 1000
// Two lots: A expires sooner than B. requireExpiry off for the core quantity cases.
const lots = (aHeld = 0) => [
  { id: 'B', quantity: 30, held: 0, expiry: 20 * day, receivedAt: 2 },
  { id: 'A', quantity: 50, held: aHeld, expiry: 10 * day, receivedAt: 1 },
]

test('request 70 across 50+30 suggests 50 then 20 (earliest expiry first)', () => {
  const r = pickFEFO(70, lots(0), { asOf: 0, requireExpiry: false })
  assert.deepEqual(r.picks, [{ lotId: 'A', quantity: 50 }, { lotId: 'B', quantity: 20 }])
  assert.equal(r.shortage, 0)
})

test('holding 10 of the first 50 shifts the pick to 40 then 30', () => {
  const r = pickFEFO(70, lots(10), { asOf: 0, requireExpiry: false })
  assert.deepEqual(r.picks, [{ lotId: 'A', quantity: 40 }, { lotId: 'B', quantity: 30 }])
  assert.equal(r.shortage, 0)
})

test('only 60 eligible surfaces a shortage of 10, never borrows from held', () => {
  const r = pickFEFO(70, [
    { id: 'A', quantity: 50, held: 20, expiry: 10 * day, receivedAt: 1 },
    { id: 'B', quantity: 30, held: 0, expiry: 20 * day, receivedAt: 2 },
  ], { asOf: 0, requireExpiry: false })
  // A pickable 30, B pickable 30 -> 60, shortage 10
  assert.equal(r.picks.reduce((s, p) => s + p.quantity, 0), 60)
  assert.equal(r.shortage, 10)
})

test('expired lots are excluded; missing expiry routes to review when required', () => {
  const r = pickFEFO(40, [
    { id: 'X', quantity: 50, held: 0, expiry: -1 * day, receivedAt: 1 }, // expired
    { id: 'Y', quantity: 50, held: 0, expiry: null, receivedAt: 2 }, // missing expiry
    { id: 'Z', quantity: 40, held: 0, expiry: 30 * day, receivedAt: 3 },
  ], { asOf: 0, requireExpiry: true })
  assert.deepEqual(r.picks, [{ lotId: 'Z', quantity: 40 }])
  assert.equal(r.shortage, 0)
  assert.deepEqual(r.review, [{ lotId: 'Y', reason: 'MISSING_EXPIRY' }])
})
