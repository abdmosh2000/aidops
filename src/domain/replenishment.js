// Stock alerts with a visible calculation — pure. See build plan 8.4 / check H08.
//
// Planning rule (initial, not a statistical forecast):
//   reorder point = average daily issues × lead time (days) + safety stock
//   days of cover = usable ÷ average daily issues
// Absent demand evidence yields "Insufficient history" (null), never an invented
// forecast. Internal transfers, corrections and damaged units are not consumption.

export function reorderPlan({ avgDailyIssues, leadTimeDays, safetyStock = 0, usable = 0, sourcePeriodDays = null } = {}) {
  const hasHistory =
    typeof avgDailyIssues === 'number' && Number.isFinite(avgDailyIssues) && avgDailyIssues > 0

  if (!hasHistory) {
    return {
      sufficientHistory: false,
      reorderPoint: null,
      daysOfCover: null,
      shouldReorder: null,
      note: 'Insufficient history',
      sourcePeriodDays,
    }
  }

  const reorderPoint = Math.round(avgDailyIssues * leadTimeDays + safetyStock)
  const daysOfCover = Math.round((usable / avgDailyIssues) * 10) / 10
  return {
    sufficientHistory: true,
    reorderPoint,
    daysOfCover,
    shouldReorder: usable <= reorderPoint,
    note: null,
    sourcePeriodDays,
  }
}
