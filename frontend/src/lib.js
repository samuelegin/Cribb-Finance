
import { getActiveNetwork } from './lib/activeNetwork.js'
import { fetchTotals } from './lib/cribb.js'

export async function fetchMetrics(net = getActiveNetwork()) {
  if (!net || net.problems.length) return null
  try {
    const t = await fetchTotals(net)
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
