// AidOps — view projections over a transfer state. Pure. Builds on the domain
// metrics() and the scenario's ISO timestamps. Every ratio exposes its
// numerator and denominator; units are never mixed. See build plan 8.5.

import { metrics } from './transfer.js'

const DISPATCHED = 120
const CLINIC_OPENING = 40

function pct(n, d) {
  if (!d) return null
  return Math.round((n / d) * 1000) / 10
}

// KPI set from section 8.5, each with numerator/denominator so the screen can
// show the fraction, not just a percentage.
export function kpis(state) {
  const m = metrics(state)
  const counted = state.receipts > 0
  return {
    physicalShare: counted ? { num: m.physical, den: DISPATCHED, percent: pct(m.physical, DISPATCHED) } : null,
    acceptedShare: counted ? { num: state.accepted, den: DISPATCHED, percent: pct(state.accepted, DISPATCHED) } : null,
    damageShare: m.physical ? { num: state.damaged, den: m.physical, percent: pct(state.damaged, m.physical) } : null,
    unconfirmedShare: counted ? { num: state.outstanding, den: DISPATCHED, percent: pct(state.outstanding, DISPATCHED) } : null,
    usableAtClinic: state.clinic,
    usableAcrossSites: m.usable,
    openCases: m.openCases,
  }
}

// Count time vs due time vs server-confirmation time, kept separate so a slow
// upload is never read as a late delivery.
export function timing({ occurredAt, acknowledgedAt, dueAt }) {
  if (!occurredAt || !dueAt) return null
  const occurred = new Date(occurredAt).getTime()
  const due = new Date(dueAt).getTime()
  const earlyMinutes = Math.round((due - occurred) / 60000)
  const syncDelayMinutes = acknowledgedAt
    ? Math.round((new Date(acknowledgedAt).getTime() - occurred) / 60000)
    : null
  return {
    firstReceiptOnTime: occurred <= due,
    earlyMinutes, // positive = this many minutes early
    syncDelayMinutes,
  }
}

// Confirmed-on-time-and-in-full: every dispatched kit usable by the deadline.
// At first count this never qualifies (outstanding + held remain).
export function onTimeInFull(state, timingResult) {
  if (!state.receipts || !timingResult) return null
  const inFull = state.outstanding === 0 && state.held === 0 && state.shortage === 0
  return timingResult.firstReceiptOnTime && inFull
}

// The three handover comparisons (section 8.2): the first count, current custody,
// and what changed between a snapshot and the current state.
export function handover(firstCount, current) {
  const atFirstCount = firstCount
    ? { accepted: firstCount.accepted, held: firstCount.held, outstanding: firstCount.outstanding }
    : null
  const currentCustody = {
    clinicUsable: current.clinic,
    held: current.held,
    outstanding: current.outstanding,
    shortage: current.shortage,
    disposed: current.disposed,
    released: current.released,
  }
  const whatChanged = firstCount
    ? {
        clinicUsable: [firstCount.clinic, current.clinic],
        held: [firstCount.held, current.held],
        outstanding: [firstCount.outstanding, current.outstanding],
        subsequentEvents: current.events.slice(firstCount.events.length).map((e) => ({ ...e })),
      }
    : null
  return { atFirstCount, currentCustody, whatChanged }
}

// Operational projection — everything a coordinator needs, open gaps included.
export function operationalReport(state) {
  const m = metrics(state)
  return {
    status: state.version === 0 ? 'pending' : state.transit > 0 ? 'dispatched' : 'received',
    dispatched: state.version === 0 ? 0 : DISPATCHED,
    accepted: state.receipts ? state.accepted : null,
    held: state.held,
    released: state.released,
    disposed: state.disposed,
    outstanding: state.outstanding,
    shortage: state.shortage,
    clinicUsable: state.clinic,
    usableAcrossSites: m.usable,
    accounted: m.accounted,
    openCases: m.openCases,
  }
}

// External projection — only approved, acknowledged, usable figures. Never held,
// outstanding, shortage, internal events, routes or raw ids. In a real system
// this is generated on the server, not hidden with CSS.
export function externalReport(state) {
  const counted = state.receipts > 0
  return {
    reference: 'SHP-0120',
    deliveredUsable: counted ? state.accepted + state.released : null,
    confirmed: counted,
    note: counted ? null : 'No acknowledged receipt yet',
  }
}
