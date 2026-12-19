// Ported from the handoff reference suite (reference/transfer.test.mjs), run
// against the repository's domain model. Same invariants, same arithmetic.
// Run with: npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { opening, dispatchExample, firstReceipt, post, metrics } from '../src/domain/transfer.js'

const sent = dispatchExample()
const receipt = firstReceipt()
const received = post(sent, receipt)
const nextReceipt = (b, a, h = 0) => ({ type: 'receive', id: 'receive-' + b.version, version: b.version, at: '17:00', accepted: a, held: h })
const resolve = (b, type, quantity) => ({ id: 'decision-' + b.version, version: b.version, type, quantity, at: '17:20', reason: 'Reviewed in simulated exercise' })
const signature = (b) => [b.store, b.transit, b.clinic, b.held, b.outstanding, b.shortage, b.disposed, metrics(b).accounted]

test('dispatch is single-use and conserves the opening total', () => {
  assert.deepEqual(signature(opening()), [300, 0, 40, 0, 0, 0, 0, 340])
  assert.deepEqual(signature(sent), [180, 120, 40, 0, 0, 0, 0, 340])
  assert.throws(() => post(sent, { ...sent.events[0], id: 'new', version: 1 }), /ALREADY_DISPATCHED/)
  assert.throws(() => post(opening(), { ...receipt, version: 0 }), /NO_OPEN_LINE/)
})

test('first receipt and percentages use the correct denominators', () => {
  assert.deepEqual(signature(received), [180, 0, 152, 5, 3, 0, 0, 340])
  const m = metrics(received)
  assert.deepEqual([m.usable, m.clinicPhysical, m.physical, m.openCases], [332, 157, 117, 2])
  assert.deepEqual([m.physicalShare, m.acceptedShare, m.damageShare].map((x) => (x * 100).toFixed(1)), ['97.5', '93.3', '4.3'])
  assert.equal(metrics(sent).physicalShare, null)
})

test('duplicate and delayed responses never replace newer state', () => {
  assert.equal(post(received, receipt), received)
  const later = post(received, nextReceipt(received, 3))
  assert.equal(post(later, receipt), later)
  assert.equal(later.receipts, 2)
  assert.throws(() => post(later, { ...receipt, accepted: 111 }), /OPERATION_MISMATCH/)
  assert.throws(() => post(later, { ...receipt, id: 'fresh' }), /VERSION_CONFLICT/)
})

test('later receipts and release are separate stock decisions', () => {
  const later = post(received, nextReceipt(received, 3))
  assert.deepEqual(signature(later), [180, 0, 155, 5, 0, 0, 0, 340])
  const released = post(later, resolve(later, 'release', 5))
  assert.deepEqual(signature(released), [180, 0, 160, 0, 0, 0, 0, 340])
  assert.equal(metrics(released).openCases, 0)
  assert.equal(released.damaged, 5)
  assert.equal(released.accepted, 115)
  assert.equal(metrics(released).physical, 120)
  assert.throws(() => post(released, nextReceipt(released, 1)), /NO_OPEN_LINE/)
})

test('documented shortage and disposal have no usable credit', () => {
  const loss = post(received, resolve(received, 'shortage', 3))
  const disposed = post(loss, resolve(loss, 'dispose', 5))
  assert.deepEqual(signature(disposed), [180, 0, 152, 0, 0, 3, 5, 340])
  assert.equal(metrics(disposed).usable, 332)
  assert.equal(metrics(disposed).physical, 117)
  assert.throws(() => post(disposed, nextReceipt(disposed, 1)), /NO_OPEN_LINE/)
})

test('partial later receipt can also contain damaged kits', () => {
  const later = post(received, nextReceipt(received, 1, 1))
  assert.deepEqual(signature(later), [180, 0, 153, 6, 1, 0, 0, 340])
  const part = post(later, resolve(later, 'release', 2))
  assert.deepEqual(signature(part), [180, 0, 155, 4, 1, 0, 0, 340])
  assert.equal(metrics(part).openCases, 2)
  assert.throws(() => post(part, nextReceipt(part, 2)), /OVER_RECEIPT/)
})

test('every invalid submission leaves the original state intact', () => {
  for (const n of ['1', null, NaN, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => post(sent, firstReceipt(n, 1)), /INVALID_QUANTITY/)
  }
  assert.throws(() => post(sent, firstReceipt(0, 0)), /INVALID_QUANTITY/)
  assert.throws(() => post(sent, firstReceipt(120, 5)), /OVER_RECEIPT/)
  assert.throws(() => post(received, resolve(received, 'release', 6)), /EXCEEDS_HOLD/)
  assert.throws(() => post(received, resolve(received, 'shortage', 4)), /EXCEEDS_OUTSTANDING/)
  assert.throws(() => post(received, { ...resolve(received, 'dispose', 3), reason: ' ' }), /REASON_REQUIRED/)
  assert.throws(() => post(sent, { ...receipt, extra: 1 }), /INVALID_FIELDS/)
  assert.throws(() => post(sent, { ...receipt, at: '25:10' }), /INVALID_TIME/)
  assert.deepEqual(signature(received), [180, 0, 152, 5, 3, 0, 0, 340])
})

test('all 7,380 valid first counts survive duplicate submission and full resolution', () => {
  let checked = 0
  for (let a = 0; a <= 120; a++) for (let h = 0; h <= 120 - a; h++) {
    if (!a && !h) continue
    const cmd = firstReceipt(a, h)
    let b = post(sent, cmd)
    assert.equal(post(b, cmd), b)
    assert.deepEqual(signature(b), [180, 0, 40 + a, h, 120 - a - h, 0, 0, 340])
    if (b.outstanding) b = post(b, nextReceipt(b, b.outstanding))
    if (b.held) b = post(b, resolve(b, 'release', b.held))
    assert.deepEqual(signature(b), [180, 0, 160, 0, 0, 0, 0, 340])
    assert.equal(post(b, cmd), b)
    checked++
  }
  assert.equal(checked, 7380)
})
