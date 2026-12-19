// AidOps — pure transfer domain model
//
// One inter-facility transfer of a single product line, modelled as a small
// state machine. Every function here is PURE: it takes a state and returns a
// new state, never mutating the input and never touching the network, the DOM,
// browser storage or Supabase. That is what lets the same logic drive the
// screen, the stock ledger, the queue and the report, and be exercised in
// plain Node tests.
//
// Accounting identity (see AidOps_Build_Plan.md section 4):
//   store + clinic + inTransit + held + unconfirmed + loss === openingTotal
// It holds after every command. `loss` is zero until stock is written off, so
// the five-bucket sum used in the reference regression test also stays equal to
// the opening total.
//
// Buckets
//   store        usable stock remaining at the origin
//   clinic       usable stock at the destination
//   inTransit    dispatched, not yet counted at the destination
//   held         counted but damaged / on hold (not usable)
//   unconfirmed  dispatched minus (accepted + held): a gap under investigation,
//                never silently treated as lost and never as usable
//   loss         unconfirmed stock formally written off (accounted, not usable)

const BUCKETS = ['store', 'clinic', 'inTransit', 'held', 'unconfirmed', 'loss']

function isNonNegativeInt(n) {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0
}

function clone(state) {
  return {
    ...state,
    balances: { ...state.balances },
    queue: state.queue.map((q) => ({ ...q })),
    receipts: state.receipts.map((r) => ({ ...r })),
    timeline: state.timeline.map((e) => ({ ...e })),
  }
}

function pushEvent(state, event) {
  state.timeline = [...state.timeline, event]
  return state
}

// The default fictional scenario (SHP-0120). All timestamps are 19 Dec 2026 UTC.
// Nothing here is a real inventory, site, person or shipment.
export const DEFAULT_FIXTURE = Object.freeze({
  reference: 'SHP-0120',
  sku: 'KIT-HYG',
  unit: 'kit',
  lot: 'LOT-24A',
  origin: 'Central store',
  destination: 'Cedar clinic',
  opening: { origin: 300, destination: 40 },
  planned: 120,
  createdAt: '2026-12-19T09:00:00Z',
  dispatchedAt: '2026-12-19T09:20:00Z',
  dueAt: '2026-12-19T14:30:00Z',
})

// Create a fresh pending transfer from a fixture. Origin and destination must
// differ (no same-site transfer) and the planned quantity must be a positive
// whole number that the origin can actually cover.
export function createTransfer(fixture = DEFAULT_FIXTURE) {
  const f = { ...DEFAULT_FIXTURE, ...fixture }
  if (f.origin === f.destination) {
    throw new Error('A transfer must move between two different sites.')
  }
  if (!isNonNegativeInt(f.planned) || f.planned <= 0) {
    throw new Error('Planned quantity must be a positive whole number.')
  }
  if (!isNonNegativeInt(f.opening.origin) || f.opening.origin < f.planned) {
    throw new Error('Origin does not hold enough stock to dispatch this transfer.')
  }
  const openingTotal = f.opening.origin + f.opening.destination
  return {
    reference: f.reference,
    sku: f.sku,
    unit: f.unit,
    lot: f.lot,
    origin: f.origin,
    destination: f.destination,
    planned: f.planned,
    openingTotal,
    status: 'pending',
    createdAt: f.createdAt,
    dispatchedAt: null,
    dueAt: f.dueAt,
    plannedDispatchAt: f.dispatchedAt,
    balances: {
      store: f.opening.origin,
      clinic: f.opening.destination,
      inTransit: 0,
      held: 0,
      unconfirmed: 0,
      loss: 0,
    },
    queue: [],
    receipts: [],
    timeline: [{ type: 'created', at: f.createdAt }],
  }
}

// Convenience used by the tests and the demo reset.
export function openingScenario(fixture) {
  return createTransfer(fixture)
}

// Pending -> dispatched. Moves the planned quantity from origin-usable into
// in-transit, once. A second dispatch is rejected rather than silently doubling.
export function dispatch(state, at) {
  if (state.status !== 'pending') {
    throw new Error('Only a pending transfer can be dispatched.')
  }
  const next = clone(state)
  next.balances.store -= next.planned
  next.balances.inTransit += next.planned
  next.status = 'dispatched'
  next.dispatchedAt = at || state.plannedDispatchAt || state.createdAt
  return pushEvent(next, { type: 'dispatched', at: next.dispatchedAt, quantity: next.planned })
}

// Validate a proposed receipt against the current state. Returns an array of
// human-readable problems; an empty array means the receipt is acceptable.
// `exception` must be set for a legitimate zero physical count, which otherwise
// needs its own workflow rather than looking like an empty form.
export function validateReceipt(state, { accepted, held, exception = false } = {}) {
  const problems = []
  if (state.status === 'pending') {
    problems.push('Dispatch the transfer before recording a receipt.')
    return problems
  }
  if (!isNonNegativeInt(accepted)) problems.push('Accepted must be a whole number of kits, zero or more.')
  if (!isNonNegativeInt(held)) problems.push('Damaged / on hold must be a whole number of kits, zero or more.')
  if (problems.length) return problems

  const outstanding = state.balances.inTransit
  if (accepted + held > outstanding) {
    problems.push(`Accepted plus damaged (${accepted + held}) exceeds the ${outstanding} still awaiting a count.`)
  }
  if (accepted + held === 0 && !exception) {
    problems.push('A zero count needs an explicit exception, not a blank receipt.')
  }
  return problems
}

// Record a counted receipt in the local queue. This is the "saved on this
// device" step: it does NOT change any balance. Balances move only when the
// receipt is acknowledged by the server. A receipt carries its own operationId
// so an acknowledgement can be matched and replayed safely.
export function queueReceipt(state, { accepted, held, id, occurredAt, exception = false }) {
  const problems = validateReceipt(state, { accepted, held, exception })
  if (problems.length) {
    throw new Error(problems[0])
  }
  if (!id) throw new Error('A receipt needs an operationId.')
  const next = clone(state)
  if (next.queue.some((q) => q.operationId === id) || next.receipts.some((r) => r.operationId === id)) {
    // Same operation already captured — queueing is idempotent too.
    return next
  }
  next.queue.push({
    operationId: id,
    accepted,
    held,
    occurredAt: occurredAt || null,
    status: 'queued',
    error: null,
  })
  return pushEvent(next, { type: 'receipt-queued', at: occurredAt || null, operationId: id, accepted, held })
}

// Server acknowledges a queued receipt. This is the only step that moves
// balances. It is idempotent by operationId: acknowledging the same operation
// again returns an identical state (one receipt, one set of movements), which
// is what makes a lost-then-retried acknowledgement safe.
export function acknowledge(state, operationId, acknowledgedAt) {
  const already = state.receipts.find((r) => r.operationId === operationId)
  if (already) {
    return clone(state) // replay — no second credit
  }
  const queued = state.queue.find((q) => q.operationId === operationId)
  if (!queued) {
    throw new Error(`No queued receipt with operationId ${operationId}.`)
  }
  const next = clone(state)
  const outstanding = next.balances.inTransit
  const unconfirmed = outstanding - queued.accepted - queued.held

  next.balances.inTransit = 0
  next.balances.clinic += queued.accepted
  next.balances.held += queued.held
  next.balances.unconfirmed += unconfirmed
  next.status = 'received'

  next.queue = next.queue.filter((q) => q.operationId !== operationId)
  const ackAt = acknowledgedAt || null
  next.receipts.push({
    operationId,
    accepted: queued.accepted,
    held: queued.held,
    unconfirmed,
    occurredAt: queued.occurredAt,
    acknowledgedAt: ackAt,
  })
  return pushEvent(next, {
    type: 'receipt-acknowledged',
    at: ackAt,
    operationId,
    accepted: queued.accepted,
    held: queued.held,
    unconfirmed,
  })
}

// Discard a queued (not yet acknowledged) receipt — e.g. the server rejected it
// or the operator abandoned the draft. It never touched balances, so this only
// removes it from the queue and records why.
export function reject(state, operationId, reason = 'rejected') {
  const queued = state.queue.find((q) => q.operationId === operationId)
  if (!queued) return clone(state)
  const next = clone(state)
  next.queue = next.queue.filter((q) => q.operationId !== operationId)
  return pushEvent(next, { type: 'receipt-rejected', operationId, reason, at: null })
}

// Resolve part of the unconfirmed gap after investigation. A later receipt moves
// stock into clinic-usable; a documented loss moves it into the loss account
// without ever increasing usable stock. Damage disposition is a separate review
// and is not handled here.
export function resolve(state, { type, quantity, reason, at }) {
  if (!isNonNegativeInt(quantity) || quantity <= 0) {
    throw new Error('Resolution quantity must be a positive whole number.')
  }
  if (quantity > state.balances.unconfirmed) {
    throw new Error('Cannot resolve more than the unconfirmed quantity.')
  }
  const next = clone(state)
  next.balances.unconfirmed -= quantity
  if (type === 'receipt') {
    next.balances.clinic += quantity
  } else if (type === 'loss') {
    next.balances.loss += quantity
  } else {
    throw new Error('Resolution type must be "receipt" or "loss".')
  }
  return pushEvent(next, { type: 'resolved', resolution: type, quantity, reason: reason || null, at: at || null })
}

export function reset(fixture) {
  return openingScenario(fixture)
}

// ---- Selectors ----

export function balances(state) {
  // Return the five operational buckets the reference test checks, plus loss.
  return { ...state.balances }
}

export function receipts(state) {
  return state.receipts.map((r) => ({ ...r }))
}

export function accountedTotal(state) {
  return BUCKETS.reduce((sum, b) => sum + state.balances[b], 0)
}
