// Quantity parsing for count inputs. Pure.
//
// Accepts whole decimal numbers written with Western (0-9), Arabic-Indic
// (٠-٩) or Persian/Urdu (۰-۹) digits, with surrounding whitespace. Rejects
// anything else — blanks, signs, decimals, exponents ("1e2"), hex, grouping
// separators — by returning NaN, so the domain rejects it as INVALID_QUANTITY.

const ARABIC_INDIC = 0x0660
const PERSIAN = 0x06f0

export function normaliseDigits(raw) {
  return String(raw).replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0)
    const base = code >= PERSIAN ? PERSIAN : ARABIC_INDIC
    return String(code - base)
  })
}

export function parseCount(raw) {
  if (raw == null) return NaN
  const s = normaliseDigits(raw).trim()
  if (!/^\d+$/.test(s)) return NaN
  const n = Number(s)
  return Number.isSafeInteger(n) ? n : NaN
}
