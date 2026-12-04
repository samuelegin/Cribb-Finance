// Landing-page metrics: read from the realm via the ABI map. If the realm/getter is unavailable, returns
// nulls and the UI renders "—". Never fabricates values.
import { RPC } from './lib/config.js'
import { fetchTotals } from './lib/cribb.js'

export async function fetchMetrics() {
  if (!RPC) return null
  try {
    const t = await fetchTotals()
    const g = v => v == null ? null : Number(BigInt(v)) / 1e6 // ugnot -> GNOT (display only)
    // "Total deposits" would need collateral valued in GNOT (needs oracle price, not exported) -> stays "—".
    return { deposits: null, loans: g(t.borrowed), supplied: g(t.supplied) }
  } catch { return null }
}
