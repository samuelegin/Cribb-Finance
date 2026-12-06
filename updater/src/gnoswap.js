export const API_URL = 'https://api.gnoswap.io/v1/tokens/prices?grade=ORACLE'

export class Reject extends Error {
  constructor(code, detail = '') { super(detail ? `${code}: ${detail}` : code); this.code = code }
}

/** Returns Map(path -> entry). Only the fields the updater relies on are used: path, usd, priceGradeType, liquidity, last7d. */
export function parsePrices(body) {
  if (body?.message !== 'Success' || !Array.isArray(body.data)) throw new Reject('API_MALFORMED')
  const out = new Map()
  for (const e of body.data) {
    if (typeof e?.path !== 'string') throw new Reject('API_MALFORMED', 'entry without path')
    if (out.has(e.path)) throw new Reject('API_MALFORMED', 'duplicate path')
    out.set(e.path, e)
  }
  return out
}

/** The API reports NO observation time for `usd`. See README "Freshness". */
export function checkFreshness(entry, { mode, maxSeriesAgeSec, now }) {
  if (mode !== 'series-heartbeat') throw new Reject('NO_OBSERVATION_TIME', 'API gives no timestamp for usd (FRESHNESS_MODE=strict)')
  const times = Array.isArray(entry.last7d) ? entry.last7d.map(p => Date.parse(p?.time)) : []
  if (!times.length || times.some(Number.isNaN)) throw new Reject('NO_OBSERVATION_TIME', 'no usable last7d series')
  const age = Math.floor((now - Math.max(...times)) / 1000)
  if (age > maxSeriesAgeSec || age < -120) throw new Reject('STALE_OBSERVATION', `series age ${age}s`)
  return age
}
