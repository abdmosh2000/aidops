// AidOps — pure projections over a transfer state.
//
// Every figure here is derived, shows its numerator and denominator where it is
// a ratio, and never mixes units. No JSX, storage or network. See
// AidOps_Build_Plan.md section 4 "Calculations and words on the screen".

function pct(numerator, denominator) {
  if (!denominator) return null
  return Math.round((numerator / denominator) * 1000) / 10 // one decimal place
}

// The most recently acknowledged receipt, or null before any acknowledgement.
export function latestReceipt(state) {
  if (!state.receipts.length) return null
  return state.receipts[state.receipts.length - 1]
}

// Quantities for the current line. Before a count, counted fields are null and
// `remaining` reads as "awaiting receipt" rather than implying everything is
// missing.
export function lineQuantities(state) {
  const r = latestReceipt(state)
  const dispatched = state.status === 'pending' ? 0 : state.planned
  if (!r) {
    return {
      dispatched,
      counted: false,
      accepted: null,
      held: null,
      physicalCount: null,
      unconfirmed: null,
      remaining: state.status === 'pending' ? null : state.balances.inTransit,
      remainingLabel: 'Awaiting receipt',
    }
  }
  const physicalCount = r.accepted + r.held
  return {
    dispatched,
    counted: true,
    accepted: r.accepted,
    held: r.held,
    physicalCount,
    unconfirmed: r.unconfirmed,
    // Remaining still open on the line = unconfirmed not yet resolved.
    remaining: state.balances.unconfirmed,
    remainingLabel: `${state.balances.unconfirmed} ${state.unit}${state.balances.unconfirmed === 1 ? '' : 's'} unconfirmed`,
  }
}

// Shares of the dispatched quantity, as explicit fractions.
export function shares(state) {
  const r = latestReceipt(state)
  if (!r) return null
  const dispatched = state.planned
  return {
    usable: { numerator: r.accepted, denominator: dispatched, percent: pct(r.accepted, dispatched) },
    physical: {
      numerator: r.accepted + r.held,
      denominator: dispatched,
      percent: pct(r.accepted + r.held, dispatched),
    },
  }
}

// Timeliness. The receipt time (when stock was counted) and the acknowledgement
// time (when the server heard about it) are kept separate, so a slow upload is
// never mistaken for a late delivery.
export function timeliness(state) {
  const r = latestReceipt(state)
  if (!r || !r.occurredAt || !state.dueAt) return null
  const occurred = new Date(r.occurredAt).getTime()
  const due = new Date(state.dueAt).getTime()
  const onTime = occurred <= due
  let ackDelayMinutes = null
  if (r.acknowledgedAt) {
    ackDelayMinutes = Math.round((new Date(r.acknowledgedAt).getTime() - occurred) / 60000)
  }
  const complete = r.unconfirmed === 0 && r.held === 0
  return {
    firstReceiptOnTime: onTime,
    complete,
    ackDelayMinutes,
    label: `First receipt ${onTime ? 'on time' : 'late'} · ${complete ? 'complete' : 'incomplete'}`,
  }
}

// Usable stock across both facilities (store + clinic). Excludes in-transit,
// held, unconfirmed and loss.
export function usableAcrossFacilities(state) {
  return state.balances.store + state.balances.clinic
}

// Operational projection: everything a coordinator needs, including the open gap.
export function operationalReport(state) {
  const q = lineQuantities(state)
  return {
    reference: state.reference,
    sku: state.sku,
    lot: state.lot,
    unit: state.unit,
    origin: state.origin,
    destination: state.destination,
    status: state.status,
    dispatched: q.dispatched,
    accepted: q.accepted,
    held: q.held,
    unconfirmed: state.balances.unconfirmed,
    loss: state.balances.loss,
    usableAtDestination: state.balances.clinic,
    usableAcrossFacilities: usableAcrossFacilities(state),
    accountedTotal:
      state.balances.store +
      state.balances.clinic +
      state.balances.inTransit +
      state.balances.held +
      state.balances.unconfirmed +
      state.balances.loss,
    shares: shares(state),
    timeliness: timeliness(state),
  }
}

// External projection: only acknowledged, usable, approved figures. Never
// includes unconfirmed or held quantities, internal notes, routes, or raw IDs.
// Returns null fields until there is an acknowledged receipt.
export function externalReport(state) {
  const r = latestReceipt(state)
  return {
    reference: state.reference,
    destination: state.destination,
    unit: state.unit,
    deliveredUsable: r ? r.accepted : null,
    confirmedAt: r ? r.acknowledgedAt : null,
    note: r ? null : 'No acknowledged receipt yet',
  }
}
