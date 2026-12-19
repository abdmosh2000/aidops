// Independent reviewer's regression tests (AidOps_Verification_a619bbc.md),
// added verbatim. They exposed the on-time-in-full defect and now guard the fix.
import test from 'node:test'
import assert from 'node:assert/strict'
import { dispatchExample, firstReceipt, post } from '../src/domain/transfer.js'
import { timing, onTimeInFull } from '../src/domain/metrics.js'
import { SCENARIO } from '../src/demo/scenario.js'

const due = timing(SCENARIO)
const count = (a, h) => post(dispatchExample(), firstReceipt(a, h))
const late = (s, n) => post(s, {
  id: 'r2', version: s.version, at: '17:00', type: 'receive', accepted: n, held: 0
})
const inspect = (s, type) => post(s, {
  id: 'quality', version: s.version, at: '17:30', type,
  quantity: s.held, reason: 'Synthetic inspection'
})

test('120 usable before the deadline qualifies', () => {
  assert.equal(onTimeInFull(count(120, 0), due), true)
})
test('117 before the deadline and 3 at 17:00 are late', () => {
  assert.equal(onTimeInFull(late(count(117, 0), 3), due), false)
})
test('discarding the only held kit cannot complete a 120-kit order', () => {
  assert.equal(onTimeInFull(inspect(count(119, 1), 'dispose'), due), false)
})
test('the standard example stays late after receipt and release', () => {
  assert.equal(onTimeInFull(inspect(late(count(112, 5), 3), 'release'), due), false)
})
test('115 usable after the later receipt and disposal is incomplete', () => {
  assert.equal(onTimeInFull(inspect(late(count(112, 5), 3), 'dispose'), due), false)
})
