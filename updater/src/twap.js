// Pure logic for pricing from GnoSwap's NATIVE on-chain observations (no I/O, no floats). Throws Reject (fail closed).
//
// What is trusted and what is not:
//  * The cumulative ticks come from GnoSwap's pool realm (Observe). A successful OracleConsult alone proves nothing about
//    HISTORY: it only repeats the same arithmetic over the same observations. History is checked here, from the
//    initialized observation slots themselves (checkCoverage).
//  * The result is a pool ratio (collateral per wugnot), converted to Cribb's price units with exact integers.
import { Reject } from './gnoswap.js'
import { MAX_U64 } from './price.js'

export const WUGNOT_KEY = 'gno.land/r/gnoland/wugnot.wugnot'
// The GnoSwap pool realm the chain client reads observations from. Shared so config can require a human to verify exactly this path per network.
export const POOL_REALM = 'gno.land/r/gnoswap/pool'
export const MIN_TICK = -887272
export const MAX_TICK = 887272
const MAX_CARDINALITY = 65535

/** Arithmetic mean tick over `seconds`, with GnoSwap's rounding (Go division truncates toward zero, then one tick
 *  lower when the delta is negative and not exact: pool/v1/oracle.gno getTWAP). Exact BigInt arithmetic. */
export function meanTick(cumStart, cumEnd, seconds) {
  if (typeof cumStart !== 'bigint' || typeof cumEnd !== 'bigint') throw new Reject('BAD_OBSERVATION_DATA', 'cumulative ticks must be integers')
  if (!Number.isSafeInteger(seconds) || seconds <= 0) throw new Reject('BAD_PARAMETER', 'lookbackSec')
  const delta = cumEnd - cumStart
  const s = BigInt(seconds)
  let t = delta / s
  if (delta < 0n && delta % s !== 0n) t -= 1n
  if (t < BigInt(MIN_TICK) || t > BigInt(MAX_TICK)) throw new Reject('TICK_OUT_OF_RANGE', String(t))
  return Number(t)
}

/** Cribb price for the pool token1 (the collateral) quoted in token0 = wugnot.
 *
 *  Pool price P = 1.0001^tick = token1 base units per token0 base unit. wugnot has 0 decimals and is 1:1 with GNOT, so one
 *  token0 base unit IS one ugnot. Cribb: price = ugnot per WHOLE collateral token * 1e6 (PriceScale), where a whole token
 *  is 10^token1Decimals base units. Therefore  price = 10^token1Decimals * 1e6 / P.
 *  Evaluated EXACTLY as a ratio of integers (10001^|tick| and 10000^|tick|) and rounded DOWN (never overvalues collateral
 *  because of rounding). GnoSwap's own TickMath is a fixed-point approximation of the same quantity. */
export function priceFromTick(tick, token1Decimals) {
  if (!Number.isInteger(tick) || tick < MIN_TICK || tick > MAX_TICK) throw new Reject('TICK_OUT_OF_RANGE', String(tick))
  if (!Number.isInteger(token1Decimals) || token1Decimals < 0 || token1Decimals > 30) throw new Reject('BAD_PARAMETER', 'token1Decimals')
  const scale = 10n ** BigInt(token1Decimals) * 10n ** 6n
  const n = BigInt(Math.abs(tick))
  const price = tick >= 0 ? (scale * 10000n ** n) / 10001n ** n : (scale * 10001n ** n) / 10000n ** n
  if (price <= 0n || price > MAX_U64) throw new Reject('PRICE_OUT_OF_RANGE', String(price))
  return price
}

/** Historical coverage from the observation ring buffer.
 *  observations: [{ index, timestamp, tickCumulative (BigInt), initialized }] as read with GetObservationAt. The list may be partial
 *  (a reader may stop once it has reached an observation at or before the target) but must contain the newest slot (`index`).
 *  Logical order is oldest -> newest starting at (index + 1) % cardinality. Uninitialized slots are ignored, never trusted. */
export function checkCoverage({ observations, index, cardinality, nowSec, lookbackSec, maxNewestAgeSec }) {
  if (!Number.isSafeInteger(cardinality) || cardinality < 1 || cardinality > MAX_CARDINALITY) throw new Reject('BAD_OBSERVATION_STATE', 'cardinality')
  if (!Number.isSafeInteger(index) || index < 0 || index >= cardinality) throw new Reject('BAD_OBSERVATION_STATE', 'index')
  if (![nowSec, lookbackSec, maxNewestAgeSec].every(n => Number.isSafeInteger(n) && n > 0)) throw new Reject('BAD_PARAMETER', 'time')
  if (maxNewestAgeSec > lookbackSec) throw new Reject('BAD_PARAMETER', 'maxNewestAgeSec must not exceed lookbackSec')
  if (!Array.isArray(observations)) throw new Reject('BAD_OBSERVATION_DATA', 'observations')

  const seen = new Set()
  const valid = []
  for (const o of observations) {
    if (!o || !Number.isSafeInteger(o.index) || o.index < 0 || o.index >= cardinality || seen.has(o.index)) throw new Reject('BAD_OBSERVATION_DATA', `slot ${o?.index}`)
    seen.add(o.index)
    if (typeof o.initialized !== 'boolean') throw new Reject('BAD_OBSERVATION_DATA', `slot ${o.index} initialized flag`)
    if (!o.initialized) continue
    if (!Number.isSafeInteger(o.timestamp) || o.timestamp <= 1 || typeof o.tickCumulative !== 'bigint') throw new Reject('BAD_OBSERVATION_DATA', `slot ${o.index} malformed`)
    valid.push(o)
  }
  const pos = o => (o.index - index - 1 + cardinality) % cardinality // newest has position cardinality - 1
  valid.sort((a, b) => pos(a) - pos(b))
  for (let i = 1; i < valid.length; i++) {
    if (valid[i].timestamp <= valid[i - 1].timestamp) throw new Reject('OBSERVATIONS_MISORDERED', `slot ${valid[i - 1].index}@${valid[i - 1].timestamp} then slot ${valid[i].index}@${valid[i].timestamp}`)
  }
  const newest = valid[valid.length - 1]
  if (!newest || newest.index !== index) throw new Reject('NEWEST_OBSERVATION_MISSING', `cursor slot ${index} is not an initialized observation`)
  if (newest.timestamp > nowSec) throw new Reject('OBSERVATION_IN_FUTURE', `${newest.timestamp} > ${nowSec}`)
  const newestAgeSec = nowSec - newest.timestamp
  if (newestAgeSec > maxNewestAgeSec) throw new Reject('STALE_NEWEST_OBSERVATION', `${newestAgeSec}s > ${maxNewestAgeSec}s`)
  const target = nowSec - lookbackSec
  const oldest = valid[0]
  if (oldest.timestamp > target) throw new Reject('INSUFFICIENT_HISTORY', `oldest checked observation ${oldest.timestamp} is after the target ${target}`)
  if (target > newest.timestamp) throw new Reject('TARGET_AFTER_NEWEST', `${target} > ${newest.timestamp}`)
  return { target, oldestTimestamp: oldest.timestamp, newestTimestamp: newest.timestamp, newestAgeSec, observationsChecked: valid.length, observationsInWindow: valid.filter(o => o.timestamp >= target).length }
}

/** snap: { nowSec (chain time), spotTick, index, cardinality, observations, cumulatives: [atLookbackAgo, atNow] (BigInt, from
 *  Observe(path, [lookbackSec, 0])), consultTick (OracleConsult(path, lookbackSec)),
 *  liquidity (BigInt, GetLiquidity: the pool's CURRENT in-range liquidity),
 *  harmonicMeanLiquidity (BigInt, OracleConsult's second result: the HISTORICAL time-weighted harmonic mean over the lookback) }
 *  p:    { lookbackSec, maxNewestAgeSec, minPoolLiquidity (BigInt, floor for CURRENT liquidity), minHarmonicMeanLiquidity (BigInt, floor
 *        for HISTORICAL harmonic mean liquidity), maxSpotDivergenceTicks, token1Decimals }
 *  Both liquidity figures are raw pool liquidity L (the same unit, GnoSwap's uint128 liquidity), NOT token amounts, TVL or USD, and
 *  they are different quantities: current liquidity can be momentarily deep (or drained) while the harmonic mean says otherwise.
 *  The harmonic mean is dominated by the thinnest moments of the window, so it is the more manipulation-resistant of the two. */
export function evaluateTwap(snap, p) {
  if (typeof p.minPoolLiquidity !== 'bigint' || p.minPoolLiquidity <= 0n) throw new Reject('BAD_PARAMETER', 'minPoolLiquidity')
  if (typeof p.minHarmonicMeanLiquidity !== 'bigint' || p.minHarmonicMeanLiquidity <= 0n) throw new Reject('BAD_PARAMETER', 'minHarmonicMeanLiquidity')
  if (!Number.isSafeInteger(p.maxSpotDivergenceTicks) || p.maxSpotDivergenceTicks < 0) throw new Reject('BAD_PARAMETER', 'maxSpotDivergenceTicks')
  const cov = checkCoverage({ observations: snap.observations, index: snap.index, cardinality: snap.cardinality, nowSec: snap.nowSec, lookbackSec: p.lookbackSec, maxNewestAgeSec: p.maxNewestAgeSec })
  if (!Array.isArray(snap.cumulatives) || snap.cumulatives.length !== 2) throw new Reject('BAD_OBSERVATION_DATA', 'Observe must return two cumulative ticks')
  const tick = meanTick(snap.cumulatives[0], snap.cumulatives[1], p.lookbackSec)
  // Same arithmetic over the same observations: catches a wrong query or a changed pool implementation, NOT bad data.
  if (!Number.isSafeInteger(snap.consultTick) || snap.consultTick !== tick) throw new Reject('TWAP_SOURCES_DISAGREE', `Observe-derived ${tick} vs OracleConsult ${snap.consultTick}`)
  // Historical harmonic mean liquidity (OracleConsult). A missing, malformed, zero or negative value is a data failure, not a low value.
  if (typeof snap.harmonicMeanLiquidity !== 'bigint' || snap.harmonicMeanLiquidity <= 0n) throw new Reject('INVALID_HARMONIC_MEAN_LIQUIDITY', String(snap.harmonicMeanLiquidity))
  if (snap.harmonicMeanLiquidity < p.minHarmonicMeanLiquidity) throw new Reject('INSUFFICIENT_HARMONIC_MEAN_LIQUIDITY', `${snap.harmonicMeanLiquidity} < ${p.minHarmonicMeanLiquidity}`)
  // Current liquidity (GetLiquidity): an independent safeguard, kept exactly as before.
  if (typeof snap.liquidity !== 'bigint' || snap.liquidity <= 0n || snap.liquidity < p.minPoolLiquidity) throw new Reject('INSUFFICIENT_POOL_LIQUIDITY', `${snap.liquidity} < ${p.minPoolLiquidity}`)
  if (!Number.isSafeInteger(snap.spotTick)) throw new Reject('BAD_OBSERVATION_DATA', 'spot tick')
  if (Math.abs(snap.spotTick - tick) > p.maxSpotDivergenceTicks) throw new Reject('TWAP_SPOT_DIVERGENCE', `spot ${snap.spotTick} vs mean ${tick}`)
  const price = priceFromTick(tick, p.token1Decimals)
  return { price, tick, spotTick: snap.spotTick, token1Decimals: p.token1Decimals, currentLiquidity: String(snap.liquidity), harmonicMeanLiquidity: String(snap.harmonicMeanLiquidity), ...cov }
}
