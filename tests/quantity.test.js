// Count-input parsing — check D08 / reviewer finding 3.
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCount } from '../src/domain/quantity.js'
import { dispatchExample, post, firstReceipt } from '../src/domain/transfer.js'

test('Arabic-Indic and Persian digits parse as whole kits', () => {
  assert.equal(parseCount('١١٢'), 112)
  assert.equal(parseCount('٥'), 5)
  assert.equal(parseCount('۱۲۰'), 120)
  assert.equal(parseCount(' 42 '), 42)
  assert.equal(parseCount('0'), 0)
})

test('exponents, decimals, signs, blanks and separators are rejected', () => {
  for (const bad of ['1e2', '1.5', '-1', '+3', '', '   ', '0x10', '1,000', 'abc', '١٫٥', null, undefined]) {
    assert.ok(Number.isNaN(parseCount(bad)), `expected NaN for ${JSON.stringify(bad)}`)
  }
})

test('pasted ١١٢ and ٥ give 117 counted and 3 outstanding', () => {
  const s = post(dispatchExample(), firstReceipt(parseCount('١١٢'), parseCount('٥')))
  assert.equal(s.accepted + s.damaged, 117)
  assert.equal(s.outstanding, 3)
})
