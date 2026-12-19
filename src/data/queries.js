// Read queries for the signed-in app. Every query is a plain single-table read
// through row-level security; joins happen in the browser (see domain/ops.js).
// That keeps the queries simple enough to verify without a running API server.
// A failed read returns { ok:false, code } — callers must show it, never fake it.

import { mapError } from './supabaseAdapter.js'

async function run(query) {
  try {
    const { data, error } = await query
    if (error) return { ok: false, code: mapError(error) }
    return { ok: true, data: data ?? [] }
  } catch (err) {
    return { ok: false, code: mapError(err) }
  }
}

// The caller's own active memberships, with organisation names.
export async function loadMemberships(sb, userId) {
  const ms = await run(sb.from('membership').select('id, org_id, role, site_id, active').eq('user_id', userId).eq('active', true))
  if (!ms.ok) return ms
  const orgIds = [...new Set(ms.data.map((m) => m.org_id))]
  if (orgIds.length === 0) return { ok: true, data: { memberships: [], orgs: [] } }
  const orgs = await run(sb.from('org').select('id, name').in('id', orgIds).order('name'))
  if (!orgs.ok) return orgs
  return { ok: true, data: { memberships: ms.data, orgs: orgs.data } }
}

// Sites, products and lots for an organisation, loaded together.
export async function loadReference(sb, orgId) {
  const [sites, products, lots] = await Promise.all([
    run(sb.from('site').select('id, name, kind, archived').eq('org_id', orgId).order('name')),
    run(sb.from('product').select('id, sku, name, unit').eq('org_id', orgId).order('sku')),
    run(sb.from('lot').select('id, product_id, code, expiry').eq('org_id', orgId).order('code')),
  ])
  for (const r of [sites, products, lots]) if (!r.ok) return r
  return { ok: true, data: { sites: sites.data, products: products.data, lots: lots.data } }
}

export function listBalances(sb, orgId) {
  return run(sb.from('stock_balance').select('site_id, lot_id, usable, held, version').eq('org_id', orgId))
}

export function listTransfers(sb, orgId) {
  return run(
    sb.from('transfer')
      .select('id, reference, status, version, from_site, to_site, due_at, created_at, dispatched_at')
      .eq('org_id', orgId)
      .order('created_at', { ascending: false }),
  )
}

export function listLines(sb, transferIds) {
  if (!transferIds.length) return Promise.resolve({ ok: true, data: [] })
  return run(sb.from('transfer_line').select('*').in('transfer_id', transferIds))
}

// One transfer with its lines, receipts and movement history.
export async function loadTransfer(sb, transferId) {
  const t = await run(
    sb.from('transfer')
      .select('id, org_id, reference, status, version, from_site, to_site, due_at, created_at, dispatched_at')
      .eq('id', transferId),
  )
  if (!t.ok) return t
  if (t.data.length === 0) return { ok: false, code: 'NOT_FOUND' }
  const [lines, receipts, movements] = await Promise.all([
    run(sb.from('transfer_line').select('*').eq('transfer_id', transferId)),
    run(sb.from('receipt').select('id, occurred_at, recorded_at, received_by, operation_id').eq('transfer_id', transferId).order('occurred_at')),
    run(sb.from('stock_movement').select('id, kind, transfer_line_id, lot_id, site_id, from_bucket, to_bucket, quantity, actor, reason, event_at, recorded_at')
      .eq('transfer_id', transferId).order('id')),
  ])
  for (const r of [lines, receipts, movements]) if (!r.ok) return r
  return { ok: true, data: { transfer: t.data[0], lines: lines.data, receipts: receipts.data, movements: movements.data } }
}

export function listOpenCases(sb, orgId) {
  return run(sb.from('open_cases').select('*').eq('org_id', orgId))
}

// Admins see the whole team (RLS); others see only their own rows.
export function listTeam(sb, orgId) {
  return run(sb.from('membership').select('id, user_id, role, site_id, active, created_at').eq('org_id', orgId).order('created_at'))
}
