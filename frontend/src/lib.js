
import { RPC } from './lib/config.js'
import { fetchTotals } from './lib/cribb.js'

export async function fetchMetrics() {
  if (!RPC) return null
  try {
    const t = await fetchTotals()
    const g = v => v == null ? null : Number(v) / 1e6

    return {
      deposits: g(t.supplied),
      loans: g(t.borrowed),
      available: g(t.available),
      markets: t.markets,
    }
  } catch {
    return null
  }
}
