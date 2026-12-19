// Reorder planning — check H08. Pure logic.
import test from 'node:test'
import assert from 'node:assert/strict'
import { reorderPlan } from '../src/domain/replenishment.js'

test('8/day, 10-day lead, 20 safety -> reorder point 100; 80 usable -> 10 days cover', () => {
  const r = reorderPlan({ avgDailyIssues: 8, leadTimeDays: 10, safetyStock: 20, usable: 80 })
  assert.equal(r.reorderPoint, 100)
  assert.equal(r.daysOfCover, 10)
  assert.equal(r.shouldReorder, true) // 80 <= 100
  assert.equal(r.sufficientHistory, true)
})

test('no demand history produces no invented forecast', () => {
  const r = reorderPlan({ avgDailyIssues: null, leadTimeDays: 10, safetyStock: 20, usable: 80 })
  assert.equal(r.reorderPoint, null)
  assert.equal(r.daysOfCover, null)
  assert.equal(r.shouldReorder, null)
  assert.equal(r.note, 'Insufficient history')
})

test('above reorder point does not fire an alert', () => {
  const r = reorderPlan({ avgDailyIssues: 8, leadTimeDays: 10, safetyStock: 20, usable: 140 })
  assert.equal(r.reorderPoint, 100)
  assert.equal(r.shouldReorder, false)
})
