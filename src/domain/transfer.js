// AidOps — authoritative transfer domain model.
//
// Faithful port of the reference model shipped in the build handoff
// (reference/transfer.mjs). One fictional shipment of integer kits, modelled as
// an append-only event log with optimistic versioning and idempotent commands.
// Deterministic: no authentication, persistence or network. A real system must
// enforce authority, row locks and operation uniqueness on the server — this
// module encodes the *rules*, not the infrastructure.
//
// Buckets and the accounting identity (always 340):
//   store + transit + clinic + held + outstanding + shortage + disposed === 340
// Trackers (not separate buckets): released, accepted, damaged, receipts.
//
// Invariants enforced on every accepted command:
//   accounted === 340
//   physical + transit + outstanding + shortage === 120   (physical = accepted + damaged)
//   held + released + disposed === damaged
//   clinic === 40 + accepted + released

const requireRule = (condition, code) => {
  if (!condition) throw new Error(code)
}
const whole = (x) => Number.isSafeInteger(x) && x >= 0

export function opening() {
  return Object.freeze({
    version: 0, store: 300, transit: 0, clinic: 40, held: 0, outstanding: 0,
    shortage: 0, disposed: 0, released: 0, accepted: 0, damaged: 0,
    receipts: 0, events: Object.freeze([]),
  })
}

export function metrics(b) {
  const physical = b.accepted + b.damaged
  const accounted = b.store + b.transit + b.clinic + b.held + b.outstanding + b.shortage + b.disposed
  return {
    physical,
    accounted,
    usable: b.store + b.clinic,
    clinicPhysical: b.clinic + b.held,
    openCases: Number(b.held > 0) + Number(b.outstanding > 0),
    acceptedShare: b.receipts ? b.accepted / 120 : null,
    physicalShare: b.receipts ? physical / 120 : null,
    damageShare: physical ? b.damaged / physical : null,
  }
}

// The only state transition. Pure: returns a new frozen state or throws a coded
// error, leaving the input untouched. Idempotent by command id; rejects a reused
// id with a different payload (OPERATION_MISMATCH) and a stale version
// (VERSION_CONFLICT). Replaying a known id returns the current state unchanged —
// it never restores an older snapshot.
export function post(b, command) {
  const { id, version, type, at } = command
  const allowed = {
    dispatch: [], receive: ['accepted', 'held'], shortage: ['quantity', 'reason'],
    release: ['quantity', 'reason'], dispose: ['quantity', 'reason'],
  }
  requireRule(Object.hasOwn(allowed, type), 'UNKNOWN_COMMAND')
  const keys = ['id', 'version', 'type', 'at', ...allowed[type]]
  requireRule(
    Object.keys(command).length === keys.length && keys.every((k) => Object.hasOwn(command, k)),
    'INVALID_FIELDS',
  )
  requireRule(typeof id === 'string' && id.trim() && whole(version), 'INVALID_ID_OR_VERSION')
  requireRule(typeof at === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(at), 'INVALID_TIME')
  if (type === 'receive') {
    requireRule(whole(command.accepted) && whole(command.held) && command.accepted + command.held > 0, 'INVALID_QUANTITY')
  }
  if (allowed[type].includes('quantity')) {
    requireRule(whole(command.quantity) && command.quantity > 0, 'INVALID_QUANTITY')
    requireRule(typeof command.reason === 'string' && command.reason.trim(), 'REASON_REQUIRED')
  }

  const prior = b.events.find((e) => e.id === id)
  if (prior) {
    requireRule(keys.every((k) => prior[k] === command[k]), 'OPERATION_MISMATCH')
    return b // replay — never restore an older snapshot
  }
  requireRule(version === b.version, 'VERSION_CONFLICT')

  const next = { ...b }
  if (type === 'dispatch') {
    requireRule(b.version === 0, 'ALREADY_DISPATCHED')
    next.store -= 120
    next.transit += 120
  } else if (type === 'receive') {
    const { accepted, held } = command
    const remaining = b.receipts ? b.outstanding : b.transit
    requireRule(b.version > 0 && remaining > 0, 'NO_OPEN_LINE')
    requireRule(accepted + held <= remaining, 'OVER_RECEIPT')
    next.transit = 0
    next.outstanding = remaining - accepted - held
    next.clinic += accepted
    next.accepted += accepted
    next.held += held
    next.damaged += held
    next.receipts++
  } else if (type === 'shortage') {
    requireRule(command.quantity <= b.outstanding, 'EXCEEDS_OUTSTANDING')
    next.outstanding -= command.quantity
    next.shortage += command.quantity
  } else {
    requireRule(command.quantity <= b.held, 'EXCEEDS_HOLD')
    next.held -= command.quantity
    if (type === 'release') {
      next.clinic += command.quantity
      next.released += command.quantity
    } else {
      next.disposed += command.quantity
    }
  }
  next.version++
  next.events = Object.freeze([...b.events, Object.freeze({ ...command })])

  const m = metrics(next)
  requireRule(m.accounted === 340, 'ACCOUNTING_ERROR')
  requireRule(m.physical + next.transit + next.outstanding + next.shortage === 120, 'SHIPMENT_ERROR')
  requireRule(next.held + next.released + next.disposed === next.damaged, 'HOLD_ERROR')
  requireRule(next.clinic === 40 + next.accepted + next.released, 'CLINIC_ERROR')
  return Object.freeze(next)
}

// ---- Convenience helpers (not part of the reference core) ----

// Apply a list of commands in order, returning the final state.
export function apply(state, commands) {
  return commands.reduce((s, c) => post(s, c), state)
}

export function dispatchExample() {
  return post(opening(), { id: 'dispatch-1', version: 0, type: 'dispatch', at: '09:20' })
}

export function firstReceipt(accepted = 112, held = 5) {
  return { id: 'demo-receipt-0120-1', version: 1, type: 'receive', at: '14:10', accepted, held }
}

// Try a command; return { ok, state } or { ok:false, code } without throwing.
// Useful for UI validation where a thrown error code becomes a message.
export function tryPost(state, command) {
  try {
    return { ok: true, state: post(state, command) }
  } catch (err) {
    return { ok: false, code: err.message }
  }
}
