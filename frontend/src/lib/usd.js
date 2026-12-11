// Display-only USD helpers. Nothing here is ever used for an amount sent on-chain.
// Prices come from GnoSwap's public price API (the same endpoint and response shape the updater/ already parses).
// UNVERIFIED: api.gnoswap.io reflects MAINNET prices, not Onyx; browser CORS access from this origin is not confirmed.
export const GNOSWAP_PRICES_URL = 'https://api.gnoswap.io/v1/tokens/prices?grade=ORACLE'
export const GNOSWAP_PRICES_PROXY = '/gnoswap-api/prices/' // same-origin rewrite (vercel.json / vite.config.js), used if the direct call is blocked
export const WUGNOT_KEY = 'gno.land/r/gnoland/wugnot.wugnot'
export const GNOT_API_PATH = WUGNOT_KEY // GnoSwap prices GNOT through its wrapped token; its price list keys are the full registry key (with the .SYMBOL suffix)

/** GnoSwap body -> Map(apiPath -> usd number). Returns null when the body is not a successful price list. */
export function parseUsdPrices(body) {
  if (body?.message !== 'Success' || !Array.isArray(body.data)) return null
  const out = new Map()
  for (const e of body.data) {
    if (typeof e?.path !== 'string') continue
    const u = Number(e.usd)
    if (Number.isFinite(u) && u > 0) out.set(e.path, u)
  }
  return out
}

/** grc20reg key "gno.land/r/gnoswap/gns.GNS" -> GnoSwap path "gno.land/r/gnoswap/gns". */
export const apiPathOf = key => (typeof key === 'string' && key ? key.replace(/\.[^./]+$/, '') : null)

export const gnotUsd = prices => prices?.get(GNOT_API_PATH) ?? prices?.get(apiPathOf(GNOT_API_PATH)) ?? null
// GnoSwap lists tokens by the full registry key ("gno.land/r/gnoswap/gns.GNS"); the suffix-less path is only a fallback.
export const collateralUsd = (prices, m) => { const k = m?.path; if (typeof k !== 'string' || !k) return null; return prices?.get(k) ?? prices?.get(apiPathOf(k)) ?? null }

/**
 * Decimals used to DISPLAY and TYPE collateral amounts. wugnot is registered on Onyx with 0 decimals, where one unit is
 * one ugnot (1e-6 GNOT). The integer sent on-chain is unchanged; only the on-screen scale is 6 so users see GNOT-sized numbers.
 */
export const uiDec = m => (m?.dec === 0 && m.path === WUGNOT_KEY ? 6 : m?.dec ?? null)

/** raw integer amount -> USD number, or null when the price is unknown. Display only (floating point). */
export function usdValue(raw, decimals, price) {
  if (raw == null || price == null || !Number.isFinite(price)) return null
  const n = Number(raw) / 10 ** decimals
  return Number.isFinite(n) ? n * price : null
}

/** "$1,234.56"; small amounts keep significant digits; null -> null. */
export function fmtUsd(n) {
  if (n == null || !Number.isFinite(n)) return null
  if (n === 0) return '$0.00'
  const a = Math.abs(n), s = n < 0 ? '-' : ''
  if (a >= 1) return `${s}$${a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  if (a < 0.000001) return `${s}<$0.000001`
  return `${s}$${Number(a.toPrecision(3)).toLocaleString('en-US', { maximumFractionDigits: 8 })}`
}
