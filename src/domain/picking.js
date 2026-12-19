// Expiry-aware picking (FEFO) — pure. See build plan section 8.3 / check H07.
//
// Sort eligible usable lots by earliest expiry, then receipt time, then a stable
// lot id. Exclude expired, blocked and held quantities. When expiry is required
// but missing, route the lot to review rather than picking it. Never borrow from
// held stock and never silently reduce the order — surface a shortage instead.

function cutoff(asOf, minShelfLifeDays, arrivalAt) {
  // Required remaining shelf life at expected destination arrival.
  const base = arrivalAt != null ? arrivalAt : asOf
  const extra = (minShelfLifeDays || 0) * 24 * 60 * 60 * 1000
  return base + extra
}

export function pickFEFO(requestQty, lots, opts = {}) {
  const { asOf = 0, requireExpiry = true, minShelfLifeDays = 0, arrivalAt = null } = opts
  const needBy = cutoff(asOf, minShelfLifeDays, arrivalAt)

  const review = []
  const eligible = []
  for (const lot of lots) {
    const pickable = Math.max(0, (lot.quantity || 0) - (lot.held || 0))
    if (lot.blocked) continue
    if (lot.expiry == null) {
      if (requireExpiry) { review.push({ lotId: lot.id, reason: 'MISSING_EXPIRY' }); continue }
    } else if (lot.expiry < needBy) {
      // Expired or too little remaining shelf life — excluded from usable stock.
      continue
    }
    if (pickable > 0) eligible.push({ ...lot, pickable })
  }

  eligible.sort((a, b) => {
    const ax = a.expiry == null ? Infinity : a.expiry
    const bx = b.expiry == null ? Infinity : b.expiry
    if (ax !== bx) return ax - bx
    const ar = a.receivedAt == null ? Infinity : a.receivedAt
    const br = b.receivedAt == null ? Infinity : b.receivedAt
    if (ar !== br) return ar - br
    return String(a.id).localeCompare(String(b.id))
  })

  const picks = []
  let remaining = requestQty
  for (const lot of eligible) {
    if (remaining <= 0) break
    const take = Math.min(lot.pickable, remaining)
    if (take > 0) {
      picks.push({ lotId: lot.id, quantity: take })
      remaining -= take
    }
  }

  return { picks, shortage: Math.max(0, remaining), review }
}
