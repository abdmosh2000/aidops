// Pure-domain tests. Run with: npm test  (node --test, no browser, no network)
import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  openingScenario,
  dispatch,
  queueReceipt,
  acknowledge,
  reject,
  resolve,
  reset,
  validateReceipt,
  balances,
  receipts,
  accountedTotal,
} from '../src/domain/transfer.js'

import {
  shares,
  timeliness,
  usableAcrossFacilities,
  externalReport,
  operationalReport,
} from '../src/domain/metrics.js'

const AT = {
  dispatched: '2026-12-19T09:20:00Z',
  occurred: '2026-12-19T14:10:00Z',
  acknowledged: '2026-12-19T16:40:00Z',
}

test('opening balances match the fixture and sum to 340', () => {
  const s = openingScenario()
  assert.deepEqual(balances(s), {
    store: 300, clinic: 40, inTransit: 0, held: 0, unconfirmed: 0, loss: 0,
  })
  assert.equal(accountedTotal(s), 340)
})

test('dispatch moves the planned quantity into transit, once', () => {
  const s = dispatch(openingScenario(), AT.dispatched)
  assert.equal(s.balances.store, 180)
  assert.equal(s.balances.inTransit, 120)
  assert.equal(accountedTotal(s), 340)
  // a second dispatch is rejected rather than doubling
  assert.throws(() => dispatch(s))
})

test('queueing a receipt does not move any balance', () => {
  const d = dispatch(openingScenario(), AT.dispatched)
  const q = queueReceipt(d, { accepted: 112, held: 5, id: 'r1', occurredAt: AT.occurred })
  assert.deepEqual(balances(q), balances(d))
})

test('canonical SHP-0120: 112 accepted, 5 damaged -> clinic 152, held 5, unconfirmed 3', () => {
  let s = dispatch(openingScenario(), AT.dispatched)
  s = queueReceipt(s, { accepted: 112, held: 5, id: 'r1', occurredAt: AT.occurred })
  s = acknowledge(s, 'r1', AT.acknowledged)
  assert.deepEqual(balances(s), {
    store: 180, clinic: 152, inTransit: 0, held: 5, unconfirmed: 3, loss: 0,
  })
  assert.equal(usableAcrossFacilities(s), 332)
  assert.equal(accountedTotal(s), 340)
  assert.equal(receipts(s).length, 1)
})

test('acknowledgement is idempotent — replay credits nothing twice', () => {
  let s = dispatch(openingScenario(), AT.dispatched)
  s = queueReceipt(s, { accepted: 112, held: 5, id: 'r1', occurredAt: AT.occurred })
  const first = acknowledge(s, 'r1', AT.acknowledged)
  const replay = acknowledge(first, 'r1', AT.acknowledged)
  assert.deepEqual(balances(replay), balances(first))
  assert.equal(receipts(replay).length, 1)
})

test('full regression loop: 340 conserved for every accepted/held up to 120, incl. replay', () => {
  for (let accepted = 0; accepted <= 120; accepted++) {
    for (let held = 0; held <= 120 - accepted; held++) {
      if (accepted + held === 0) continue
      const dispatched = dispatch(openingScenario(), AT.dispatched)
      const queued = queueReceipt(dispatched, { accepted, held, id: 'same-receipt', occurredAt: AT.occurred })
      assert.deepEqual(balances(queued), balances(dispatched))
      const first = acknowledge(queued, 'same-receipt', AT.acknowledged)
      const replay = acknowledge(first, 'same-receipt', AT.acknowledged)
      assert.deepEqual(balances(replay), balances(first))
      assert.equal(receipts(replay).length, 1)
      const b = balances(replay)
      assert.equal(b.store, 180)
      assert.equal(b.clinic, 40 + accepted)
      assert.equal(b.inTransit, 0)
      assert.equal(b.held, held)
      assert.equal(b.unconfirmed, 120 - accepted - held)
      assert.equal(b.store + b.clinic + b.inTransit + b.held + b.unconfirmed, 340)
    }
  }
})

test('all 120 accepted -> clinic 160, no hold, no discrepancy', () => {
  let s = dispatch(openingScenario(), AT.dispatched)
  s = queueReceipt(s, { accepted: 120, held: 0, id: 'r1', occurredAt: AT.occurred })
  s = acknowledge(s, 'r1', AT.acknowledged)
  assert.equal(s.balances.clinic, 160)
  assert.equal(s.balances.held, 0)
  assert.equal(s.balances.unconfirmed, 0)
  assert.equal(s.balances.store, 180)
})

test('115 accepted, 5 damaged -> clinic 155, held 5, unconfirmed 0 (quality case stays open)', () => {
  let s = dispatch(openingScenario(), AT.dispatched)
  s = queueReceipt(s, { accepted: 115, held: 5, id: 'r1', occurredAt: AT.occurred })
  s = acknowledge(s, 'r1', AT.acknowledged)
  assert.equal(s.balances.clinic, 155)
  assert.equal(s.balances.held, 5)
  assert.equal(s.balances.unconfirmed, 0)
})

test('validation rejects blank, negative, fractional, overage, zero and same-site', () => {
  const d = dispatch(openingScenario(), AT.dispatched)
  assert.ok(validateReceipt(d, { accepted: undefined, held: 0 }).length)
  assert.ok(validateReceipt(d, { accepted: -1, held: 0 }).length)
  assert.ok(validateReceipt(d, { accepted: 1.5, held: 0 }).length)
  assert.ok(validateReceipt(d, { accepted: 120, held: 5 }).length) // 125 > 120 outstanding
  assert.ok(validateReceipt(d, { accepted: 0, held: 0 }).length) // zero needs an exception
  assert.equal(validateReceipt(d, { accepted: 0, held: 0, exception: true }).length, 0)
  assert.equal(validateReceipt(d, { accepted: 112, held: 5 }).length, 0)
  // same-site transfer is refused at creation
  assert.throws(() => openingScenario({ origin: 'A', destination: 'A' }))
})

test('cannot receive before dispatch', () => {
  const s = openingScenario()
  assert.ok(validateReceipt(s, { accepted: 1, held: 0 }).length)
  assert.throws(() => queueReceipt(s, { accepted: 1, held: 0, id: 'r1' }))
})

test('reject discards a queued receipt without moving balances', () => {
  const d = dispatch(openingScenario(), AT.dispatched)
  const q = queueReceipt(d, { accepted: 112, held: 5, id: 'r1', occurredAt: AT.occurred })
  const r = reject(q, 'r1', 'server rejected')
  assert.deepEqual(balances(r), balances(d))
  assert.equal(r.queue.length, 0)
})

test('resolve: a later receipt of 3 raises clinic usable to 155, outstanding to 0', () => {
  let s = dispatch(openingScenario(), AT.dispatched)
  s = acknowledge(queueReceipt(s, { accepted: 112, held: 5, id: 'r1', occurredAt: AT.occurred }), 'r1', AT.acknowledged)
  s = resolve(s, { type: 'receipt', quantity: 3, reason: 'second truck' })
  assert.equal(s.balances.clinic, 155)
  assert.equal(s.balances.unconfirmed, 0)
  assert.equal(accountedTotal(s), 340)
})

test('resolve: a documented loss of 3 writes off without raising usable', () => {
  let s = dispatch(openingScenario(), AT.dispatched)
  s = acknowledge(queueReceipt(s, { accepted: 112, held: 5, id: 'r1', occurredAt: AT.occurred }), 'r1', AT.acknowledged)
  s = resolve(s, { type: 'loss', quantity: 3, reason: 'confirmed lost' })
  assert.equal(s.balances.clinic, 152)
  assert.equal(s.balances.unconfirmed, 0)
  assert.equal(s.balances.loss, 3)
  assert.equal(accountedTotal(s), 340)
})

test('shares show numerator/denominator: usable 112/120 = 93.3%, physical 117/120 = 97.5%', () => {
  let s = dispatch(openingScenario(), AT.dispatched)
  s = acknowledge(queueReceipt(s, { accepted: 112, held: 5, id: 'r1', occurredAt: AT.occurred }), 'r1', AT.acknowledged)
  const sh = shares(s)
  assert.deepEqual(sh.usable, { numerator: 112, denominator: 120, percent: 93.3 })
  assert.deepEqual(sh.physical, { numerator: 117, denominator: 120, percent: 97.5 })
})

test('timeliness separates count time from upload time', () => {
  let s = dispatch(openingScenario(), AT.dispatched)
  s = acknowledge(queueReceipt(s, { accepted: 112, held: 5, id: 'r1', occurredAt: AT.occurred }), 'r1', AT.acknowledged)
  const t = timeliness(s)
  assert.equal(t.firstReceiptOnTime, true) // 14:10 before 14:30 due
  assert.equal(t.complete, false)
  assert.equal(t.ackDelayMinutes, 150) // 14:10 -> 16:40
  assert.equal(t.label, 'First receipt on time · incomplete')
})

test('external report excludes unconfirmed and held; shows only approved usable', () => {
  let s = dispatch(openingScenario(), AT.dispatched)
  s = acknowledge(queueReceipt(s, { accepted: 112, held: 5, id: 'r1', occurredAt: AT.occurred }), 'r1', AT.acknowledged)
  const ext = externalReport(s)
  assert.equal(ext.deliveredUsable, 112)
  assert.equal('held' in ext, false)
  assert.equal('unconfirmed' in ext, false)
  // before any acknowledgement, the external report says so rather than guessing
  const none = externalReport(dispatch(openingScenario(), AT.dispatched))
  assert.equal(none.deliveredUsable, null)
})

test('reset returns to the opening state', () => {
  const dirty = acknowledge(
    queueReceipt(dispatch(openingScenario(), AT.dispatched), { accepted: 112, held: 5, id: 'r1' }),
    'r1',
  )
  assert.notEqual(dirty.status, 'pending')
  const fresh = reset()
  assert.deepEqual(balances(fresh), balances(openingScenario()))
  assert.equal(operationalReport(fresh).status, 'pending')
})
