// Pure helpers for the signed-in app: permissions, joins, previews and
// formatting. No React, no network. Mirrors the database rules so the screen
// can show the right actions and an accurate preview before the server decides.

// Same rule as the database's app_has_role(): an active membership with one of
// the roles, either organisation-wide (site_id null) or for this site.
export function can(memberships, roles, siteId = null) {
  return (memberships || []).some(
    (m) => m.active !== false && roles.includes(m.role) && (m.site_id == null || siteId == null || m.site_id === siteId),
  )
}

export const ROLES = ['admin', 'coordinator', 'storekeeper', 'receiver', 'reviewer', 'driver']
export const CAN_CREATE = ['admin', 'coordinator', 'storekeeper']
export const CAN_DISPATCH = ['admin', 'coordinator', 'storekeeper']
export const CAN_RECEIVE = ['admin', 'coordinator', 'receiver']
export const CAN_APPROVE_SHORTAGE = ['admin', 'coordinator']
export const CAN_DECIDE_HOLD = ['admin', 'coordinator', 'reviewer']
export const CAN_SETUP = ['admin', 'coordinator']

export function indexBy(rows, key = 'id') {
  const out = {}
  for (const r of rows || []) out[r[key]] = r
  return out
}

export function lotLabel(lot, productsById) {
  if (!lot) return 'Unknown lot'
  const p = productsById?.[lot.product_id]
  return p ? `${p.name} · ${p.sku} · ${lot.code}` : lot.code
}

export function unitOf(lot, productsById) {
  return productsById?.[lot?.product_id]?.unit ?? 'unit'
}

// 'expired' | 'soon' (within `soonDays`) | 'ok' | 'none'
export function expiryStatus(expiry, today = new Date(), soonDays = 60) {
  if (!expiry) return 'none'
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const e = Date.parse(`${expiry}T00:00:00Z`)
  if (Number.isNaN(e)) return 'none'
  if (e < t) return 'expired'
  if (e - t <= soonDays * 86400000) return 'soon'
  return 'ok'
}

// Stock grouped by product and unit — never adds unlike units together.
export function stockByProduct(balances, lots, products) {
  const lotsById = indexBy(lots)
  const productsById = indexBy(products)
  const groups = {}
  for (const b of balances || []) {
    const lot = lotsById[b.lot_id]
    const p = lot && productsById[lot.product_id]
    if (!p) continue
    const key = `${p.id}|${p.unit}`
    const g = (groups[key] ||= { productId: p.id, sku: p.sku, name: p.name, unit: p.unit, usable: 0, held: 0, sites: new Set() })
    g.usable += b.usable
    g.held += b.held
    if (b.usable + b.held > 0) g.sites.add(b.site_id)
  }
  return Object.values(groups)
    .map((g) => ({ ...g, sites: g.sites.size }))
    .sort((a, b) => a.sku.localeCompare(b.sku))
}

// Quantity per unit for a set of lines, e.g. [{unit:'kit', planned:120}].
export function quantityByUnit(lines, lotsById, productsById, field = 'planned') {
  const out = {}
  for (const l of lines || []) {
    const unit = unitOf(lotsById[l.lot_id], productsById)
    out[unit] = (out[unit] || 0) + (l[field] || 0)
  }
  return Object.entries(out).map(([unit, qty]) => ({ unit, qty }))
}

// "3 kits", "1 kit", "25 kg" — abbreviations and symbols are never pluralised.
const INVARIANT_UNITS = new Set(['kg', 'g', 'mg', 'l', 'ml', 't', 'mt', 'lb', 'oz', 'm', 'cm'])
export function qty(n, unit = 'unit') {
  const plain = INVARIANT_UNITS.has(String(unit).toLowerCase()) || n === 1 || /s$/i.test(unit)
  return `${n} ${unit}${plain ? '' : 's'}`
}

export function formatQuantities(list) {
  if (!list.length) return '—'
  return list.map(({ qty: n, unit }) => qty(n, unit)).join(' · ')
}

// What a line still needs: 'transit' (not yet counted), 'outstanding'
// (counted, difference unresolved), 'hold' (damaged awaiting decision), 'done'.
export function lineOpenState(line) {
  if (line.in_transit > 0) return 'transit'
  if (line.outstanding > 0) return 'outstanding'
  if (line.held > 0) return 'hold'
  return 'done'
}

export function remainingToCount(line) {
  return line.in_transit > 0 ? line.in_transit : line.outstanding
}

// Preview a receipt on one line, using the same rules as receive_transfer().
// Returns { ok, after } or { ok:false, code }.
export function previewReceipt(line, accepted, held) {
  const isWhole = (n) => Number.isSafeInteger(n) && n >= 0
  if (!isWhole(accepted) || !isWhole(held) || accepted + held === 0) return { ok: false, code: 'INVALID_QUANTITY' }
  const remaining = remainingToCount(line)
  if (remaining === 0) return { ok: false, code: 'NO_OPEN_LINE' }
  if (accepted + held > remaining) return { ok: false, code: 'OVER_RECEIPT' }
  return {
    ok: true,
    after: {
      ...line,
      in_transit: 0,
      outstanding: remaining - accepted - held,
      accepted: line.accepted + accepted,
      damaged: line.damaged + held,
      held: line.held + held,
    },
  }
}

// Preview a decision on one line: 'shortage' | 'release' | 'dispose'.
export function previewDecision(line, kind, quantity) {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) return { ok: false, code: 'INVALID_QUANTITY' }
  if (kind === 'shortage') {
    if (quantity > line.outstanding) return { ok: false, code: 'EXCEEDS_OUTSTANDING' }
    return { ok: true, after: { ...line, outstanding: line.outstanding - quantity, shortage: line.shortage + quantity } }
  }
  if (quantity > line.held) return { ok: false, code: 'EXCEEDS_HOLD' }
  if (kind === 'release') return { ok: true, after: { ...line, held: line.held - quantity, released: line.released + quantity } }
  if (kind === 'dispose') return { ok: true, after: { ...line, held: line.held - quantity, disposed: line.disposed + quantity } }
  return { ok: false, code: 'UNKNOWN_COMMAND' }
}

// Whoever recorded a receipt on this transfer may not approve its decisions.
export function recordedAReceipt(receipts, userId) {
  return (receipts || []).some((r) => r.received_by === userId)
}

export function minutesBetween(fromIso, toIso) {
  if (!fromIso || !toIso) return null
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60000)
}

// <input type="datetime-local"> value in the user's local time.
export function toLocalInput(date = new Date()) {
  const d = new Date(date)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// Back to an ISO timestamp; null when blank or invalid.
export function fromLocalInput(value) {
  if (!value) return null
  const t = new Date(value)
  return Number.isNaN(t.getTime()) ? null : t.toISOString()
}

export function formatDateTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function suggestReference(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `SHP-${String(now.getFullYear()).slice(2)}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
}
