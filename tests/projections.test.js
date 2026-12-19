// View projections — KPIs, timing, handover, external report. Pure.
import test from 'node:test'
import assert from 'node:assert/strict'
import { dispatchExample, firstReceipt, post } from '../src/domain/transfer.js'
import { kpis, timing, onTimeInFull, handover, externalReport, usableByDeadline, usableFromTransfer } from '../src/domain/metrics.js'

const SC = {
  occurredAt: '2026-12-19T14:10:00Z',
  acknowledgedAt: '2026-12-19T16:40:00Z',
  dueAt: '2026-12-19T14:30:00Z',
}
const received = post(dispatchExample(), firstReceipt())

test('KPIs expose numerator/denominator and the plan percentages', () => {
  const k = kpis(received)
  assert.deepEqual(k.physicalShare, { num: 117, den: 120, percent: 97.5 })
  assert.deepEqual(k.acceptedShare, { num: 112, den: 120, percent: 93.3 })
  assert.deepEqual(k.damageShare, { num: 5, den: 117, percent: 4.3 })
  assert.deepEqual(k.unconfirmedShare, { num: 3, den: 120, percent: 2.5 })
  assert.equal(k.usableAtClinic, 152)
  assert.equal(k.usableAcrossSites, 332)
  assert.equal(k.openCases, 2)
})

test('timing separates 20 minutes early from a 150-minute sync delay', () => {
  const t = timing(SC)
  assert.equal(t.firstReceiptOnTime, true)
  assert.equal(t.earlyMinutes, 20)
  assert.equal(t.syncDelayMinutes, 150)
  assert.equal(onTimeInFull(received, t), false) // outstanding + held remain
})

test('handover shows first count, current custody and what changed', () => {
  const later = post(received, { type: 'receive', id: 'r2', version: received.version, at: '17:00', accepted: 3, held: 0 })
  const released = post(later, { id: 'd1', version: later.version, type: 'release', quantity: 5, at: '17:20', reason: 'inspected' })
  const h = handover(received, released)
  assert.deepEqual(h.atFirstCount, { accepted: 112, held: 5, outstanding: 3 })
  assert.equal(h.currentCustody.clinicUsable, 160)
  assert.deepEqual(h.whatChanged.clinicUsable, [152, 160])
  assert.deepEqual(h.whatChanged.held, [5, 0])
  assert.equal(h.whatChanged.subsequentEvents.length, 2)
})

test('external report shows only approved usable, excludes held/outstanding', () => {
  const ext = externalReport(received)
  assert.equal(ext.deliveredUsable, 112) // accepted + released(0)
  assert.equal('held' in ext, false)
  assert.equal('outstanding' in ext, false)
  const none = externalReport(dispatchExample())
  assert.equal(none.deliveredUsable, null)
})

test('usable-by-deadline uses effective event times; 115 later is still not on time', () => {
  const later = post(received, { type: 'receive', id: 'r2', version: received.version, at: '17:00', accepted: 3, held: 0 })
  const disposed = post(later, { id: 'q', version: later.version, type: 'dispose', quantity: 5, at: '17:30', reason: 'inspected' })
  assert.equal(usableByDeadline(disposed, SC.dueAt), 112)
  assert.equal(usableFromTransfer(disposed), 115)
  assert.equal(onTimeInFull(disposed, timing(SC)), false)
  // unknown before any receipt
  assert.equal(onTimeInFull(dispatchExample(), timing(SC)), null)
})
