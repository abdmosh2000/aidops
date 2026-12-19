// Supabase adapter for real operations.
//
// Every write goes through one of the transactional database functions in
// supabase/migrations/20261219014519_operations_core.sql. The browser never
// writes tables directly (the database refuses it), so this module is the only
// write path. It:
//   - generates a client operation id per command, so a retry after a dropped
//     connection is safe (the server replays the original result);
//   - sends the version the user was looking at, so a stale screen produces
//     VERSION_CONFLICT instead of a silent overwrite;
//   - maps database errors to the same codes the domain model uses;
//   - never falls back to fake or cached data when a call fails.
//
// The client must be a signed-in supabase-js client. Reads go through RLS.

const KNOWN_CODES = new Set([
  'NOT_AUTHENTICATED', 'FORBIDDEN', 'NOT_FOUND', 'VERSION_CONFLICT', 'OPERATION_MISMATCH',
  'INVALID_OPERATION_ID', 'INVALID_QUANTITY', 'INVALID_TIME', 'INVALID_ID', 'INVALID_LINE', 'INVALID_LOT',
  'INVALID_SITE', 'INVALID_SITE_OR_LOT', 'INVALID_REFERENCE', 'SAME_SITE', 'NO_LINES', 'DUPLICATE_LINE',
  'DUPLICATE_REFERENCE', 'ALREADY_DISPATCHED', 'INSUFFICIENT_STOCK', 'LOT_EXPIRED', 'NO_OPEN_LINE',
  'OVER_RECEIPT', 'EXCEEDS_OUTSTANDING', 'EXCEEDS_HOLD', 'REASON_REQUIRED', 'SELF_APPROVAL',
  'RETURN_REQUIRED', 'OPENING_EXISTS', 'UNIT_MISMATCH', 'UNKNOWN_COMMAND', 'CANNOT_REMOVE_OWN_ADMIN',
])

export function mapError(error) {
  if (!error) return null
  const message = String(error.message || '')
  if (KNOWN_CODES.has(message)) return message
  if (/permission denied/i.test(message) || error.code === '42501') return 'FORBIDDEN'
  if (/JWT|not authenticated/i.test(message)) return 'NOT_AUTHENTICATED'
  if (/fetch|network|Failed to fetch|timeout/i.test(message)) return 'NETWORK'
  return 'UNEXPECTED'
}

export function newOperationId() {
  return globalThis.crypto?.randomUUID?.() ?? `op-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function createSupabaseAdapter(supabase) {
  if (!supabase || typeof supabase.rpc !== 'function') {
    throw new Error('createSupabaseAdapter needs a supabase-js client')
  }

  // Call an RPC. On a network failure the SAME operation id can be retried with
  // retry(); the server returns the original result if it already committed.
  async function call(fn, args) {
    let data, error
    try {
      ;({ data, error } = await supabase.rpc(fn, args))
    } catch (err) {
      error = err
    }
    if (error) {
      const code = mapError(error)
      return { ok: false, code, retryable: code === 'NETWORK', args, fn }
    }
    return { ok: true, data, replayed: Boolean(data?.replayed) }
  }

  return {
    // Re-send a failed command with its original operation id and payload.
    retry(failed) {
      return call(failed.fn, failed.args)
    },

    // ---- organisation setup ----
    createOrganisation({ name }) {
      return call('create_organisation', { p_name: name })
    },

    createSite({ org, name, kind }) {
      return call('create_site', { p_org: org, p_name: name, p_kind: kind })
    },

    createLot({ org, sku, productName, unit, lotCode, expiry = null }) {
      return call('create_lot', {
        p_org: org, p_sku: sku, p_product_name: productName, p_unit: unit, p_lot_code: lotCode, p_expiry: expiry,
      })
    },

    recordOpening({ org, site, lot, quantity, eventAt = new Date().toISOString(), operationId = newOperationId() }) {
      return call('record_opening_balance', {
        p_operation_id: operationId, p_org: org, p_site: site, p_lot: lot, p_quantity: quantity, p_event_at: eventAt,
      })
    },

    setMembership({ org, user, role, site = null, active = true }) {
      return call('set_membership', { p_org: org, p_user: user, p_role: role, p_site: site, p_active: active })
    },

    createTransfer({ org, reference, fromSite, toSite, dueAt = null, lines, operationId = newOperationId() }) {
      return call('create_transfer', {
        p_operation_id: operationId, p_org: org, p_reference: reference, p_from: fromSite, p_to: toSite,
        p_due_at: dueAt, p_lines: lines.map((l) => ({ lot_id: l.lotId, quantity: l.quantity })),
      })
    },

    dispatch({ transferId, version, eventAt = new Date().toISOString(), operationId = newOperationId() }) {
      return call('dispatch_transfer', {
        p_operation_id: operationId, p_transfer: transferId, p_expected_version: version, p_event_at: eventAt,
      })
    },

    // eventAt is when the goods were physically counted, which may be hours
    // before this call if the device was offline.
    receive({ transferId, version, eventAt, lines, operationId = newOperationId() }) {
      return call('receive_transfer', {
        p_operation_id: operationId, p_transfer: transferId, p_expected_version: version, p_event_at: eventAt,
        p_lines: lines.map((l) => ({ line_id: l.lineId, accepted: l.accepted, held: l.held })),
      })
    },

    approveShortage({ transferId, version, lineId, quantity, reason, eventAt = new Date().toISOString(), operationId = newOperationId() }) {
      return call('approve_shortage', {
        p_operation_id: operationId, p_transfer: transferId, p_expected_version: version, p_line: lineId,
        p_quantity: quantity, p_reason: reason, p_event_at: eventAt,
      })
    },

    decideHold({ transferId, version, lineId, action, quantity, reason, eventAt = new Date().toISOString(), operationId = newOperationId() }) {
      return call('decide_hold', {
        p_operation_id: operationId, p_transfer: transferId, p_expected_version: version, p_line: lineId,
        p_action: action, p_quantity: quantity, p_reason: reason, p_event_at: eventAt,
      })
    },

    cancel({ transferId, version, reason, operationId = newOperationId() }) {
      return call('cancel_transfer', {
        p_operation_id: operationId, p_transfer: transferId, p_expected_version: version, p_reason: reason,
      })
    },

    // Reads go through row-level security; a failure is reported, never faked.
    async getTransfer(transferId) {
      const { data, error } = await supabase
        .from('transfer')
        .select('id, reference, status, version, from_site, to_site, due_at, dispatched_at, transfer_line(*)')
        .eq('id', transferId)
        .single()
      if (error) return { ok: false, code: mapError(error) }
      return { ok: true, data }
    },

    async openCases(org) {
      const { data, error } = await supabase.from('open_cases').select('*').eq('org_id', org)
      if (error) return { ok: false, code: mapError(error) }
      return { ok: true, data }
    },
  }
}
