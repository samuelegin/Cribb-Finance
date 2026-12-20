import { test } from 'node:test'
import assert from 'node:assert/strict'
import { meanTick, priceFromTick, checkCoverage, evaluateTwap, WUGNOT_KEY } from '../src/twap.js'
import { evaluate } from '../src/evaluate.js'
import { run } from '../src/run.js'
import { loadConfig } from '../src/config.js'

// FIXTURES. Real, from the 10 Dec 2026 on-chain verification reported for the WUGNOT/GNS pool (fee 3000):
//   slot 1 @ 1796889369, slot 2 @ 1796893774, query time 1796894082, lookback 1800 (target 1796892282),
//   Observe -> cumulative ticks 54974148580 / 54999035380, mean tick 13826, OracleConsult -> 13826.
// SYNTHETIC (invented for the tests, not chain data): slot 0, every cumulative tick except the two Observe values, liquidity,
// spot tick, and all circular-buffer / malformed cases.
const NOW = 1796894082, LOOK = 1800, MAXAGE = 900
const obs = (index, timestamp, c = 0n, initialized = true) => ({ index, timestamp, tickCumulative: c, initialized })
const unusedSlots = from => Array.from({ length: 100 - from }, (_, i) => obs(from + i, 1, 0n, false)) // GnoSwap grow(): timestamp 1, uninitialized
const FIX = () => [obs(0, 1796880000), obs(1, 1796889369), obs(2, 1796893774), ...unusedSlots(3)]
const snap = (o = {}) => ({ nowSec: NOW, spotTick: 13826, index: 2, cardinality: 100, observations: FIX(), cumulatives: [54974148580n, 54999035380n], consultTick: 13826, liquidity: 5000000n, harmonicMeanLiquidity: 4000000n, ...o })
const P = { lookbackSec: LOOK, maxNewestAgeSec: MAXAGE, minPoolLiquidity: 1000n, minHarmonicMeanLiquidity: 2000n, maxSpotDivergenceTicks: 50, token1Decimals: 6 }
const rejects = (code, s, p = P) => assert.throws(() => evaluateTwap(s, p), e => e.code === code, code)

test('valid historical coverage on the verified Dec 10 observations', () => {
  const r = evaluateTwap(snap(), P)
  assert.equal(r.tick, 13826)
  assert.equal(r.target, 1796892282)
  assert.deepEqual([r.oldestTimestamp, r.newestTimestamp, r.newestAgeSec], [1796880000, 1796893774, 308])
  assert.equal(r.observationsInWindow, 1) // only slot 2 lies inside the 30-minute window: the average leans on interpolation
  assert.equal(r.price, 250942644329n)
})

test('missing historical coverage is rejected', () => {
  // the pool only has history from after the target: the on-chain "target before oldest observation" case
  rejects('INSUFFICIENT_HISTORY', snap({ observations: [obs(0, 1796893000), obs(1, 1796893774), ...unusedSlots(2)], index: 1 }))
  // longer lookback than the recorded history
  rejects('INSUFFICIENT_HISTORY', snap(), { ...P, lookbackSec: 20000, maxNewestAgeSec: 900 })
})

test('uninitialized slots are ignored; an uninitialized cursor slot is rejected', () => {
  assert.equal(evaluateTwap(snap(), P).observationsChecked, 3)
  // a never-written slot carries timestamp 1 and must not be mistaken for history
  assert.equal(checkCoverage({ observations: FIX(), index: 2, cardinality: 100, nowSec: NOW, lookbackSec: LOOK, maxNewestAgeSec: MAXAGE }).oldestTimestamp, 1796880000)
  rejects('NEWEST_OBSERVATION_MISSING', snap({ observations: [obs(0, 1796880000), obs(1, 1796889369), obs(2, 1, 0n, false), ...unusedSlots(3)] }))
  rejects('NEWEST_OBSERVATION_MISSING', snap({ observations: [obs(0, 1796880000), obs(1, 1796889369)] })) // cursor slot not supplied at all
  rejects('BAD_OBSERVATION_DATA', snap({ observations: [obs(0, 1796880000), obs(1, 1, 0n, true), obs(2, 1796893774)] })) // "initialized" with the placeholder timestamp
})

test('circular buffer ordering: oldest is the slot after the cursor, not slot 0', () => {
  // cardinality 5 and wrapped: newest at slot 1, so logical order is 2,3,4,0,1
  const wrapped = [obs(2, 1796870000), obs(3, 1796875000), obs(4, 1796880000), obs(0, 1796889000), obs(1, 1796893774)]
  const c = checkCoverage({ observations: wrapped, index: 1, cardinality: 5, nowSec: NOW, lookbackSec: LOOK, maxNewestAgeSec: MAXAGE })
  assert.deepEqual([c.oldestTimestamp, c.newestTimestamp, c.observationsChecked], [1796870000, 1796893774, 5])
  // the same timestamps in the order a naive "slot 0 is oldest" reader would assume must be refused
  const naive = [obs(0, 1796870000), obs(1, 1796875000), obs(2, 1796880000), obs(3, 1796889000), obs(4, 1796893774)]
  assert.throws(() => checkCoverage({ observations: naive, index: 1, cardinality: 5, nowSec: NOW, lookbackSec: LOOK, maxNewestAgeSec: MAXAGE }), e => e.code === 'OBSERVATIONS_MISORDERED')
  // not wrapped yet: slots after the cursor are uninitialized, oldest is slot 0
  assert.equal(checkCoverage({ observations: FIX(), index: 2, cardinality: 100, nowSec: NOW, lookbackSec: LOOK, maxNewestAgeSec: MAXAGE }).oldestTimestamp, 1796880000)
})

test('stale newest observation is rejected', () => {
  rejects('STALE_NEWEST_OBSERVATION', snap({ nowSec: NOW + 3000 })) // 3308s old
  rejects('STALE_NEWEST_OBSERVATION', snap({ nowSec: NOW + 593 })) // 901s > 900s
  assert.equal(evaluateTwap(snap({ nowSec: NOW + 592 }), P).newestAgeSec, 900) // boundary is inclusive
})

test('invalid observation timestamps and malformed data are rejected', () => {
  rejects('OBSERVATION_IN_FUTURE', snap({ nowSec: 1796893000 }))
  rejects('OBSERVATIONS_MISORDERED', snap({ observations: [obs(0, 1796880000), obs(1, 1796894000), obs(2, 1796893774), ...unusedSlots(3)] }))
  rejects('OBSERVATIONS_MISORDERED', snap({ observations: [obs(0, 1796880000), obs(1, 1796889369), obs(2, 1796889369), ...unusedSlots(3)] })) // duplicate time
  rejects('BAD_OBSERVATION_DATA', snap({ observations: [obs(0, 1796880000), obs(0, 1796889369), obs(2, 1796893774)] })) // duplicate slot
  rejects('BAD_OBSERVATION_DATA', snap({ observations: [obs(0, 1796880000), obs(1, 17968.5), obs(2, 1796893774)] }))
  rejects('BAD_OBSERVATION_DATA', snap({ observations: [obs(0, 1796880000), { index: 1, timestamp: 1796889369, tickCumulative: 5, initialized: true }, obs(2, 1796893774)] })) // not a BigInt
  rejects('BAD_OBSERVATION_DATA', snap({ observations: [obs(0, 1796880000), obs(1, 1796889369, 0n, 'yes'), obs(2, 1796893774)] }))
  rejects('BAD_OBSERVATION_STATE', snap({ index: 100 }))
  rejects('BAD_OBSERVATION_STATE', snap({ cardinality: 0 }))
  rejects('BAD_OBSERVATION_DATA', snap({ cumulatives: [1n] }))
  rejects('BAD_PARAMETER', snap(), { ...P, maxNewestAgeSec: LOOK + 1 })
})

test('mean tick uses the actual cumulative difference and GnoSwap rounding', () => {
  assert.equal(meanTick(54974148580n, 54999035380n, 1800), 13826) // 24,886,800 / 1800 exactly
  assert.equal(meanTick(0n, 1800n * 7n + 1799n, 1800), 7) // truncates toward zero
  assert.equal(meanTick(0n, -3600n, 1800), -2) // exact negative: no extra tick
  assert.equal(meanTick(0n, -1801n, 1800), -2) // negative, not exact: one tick lower (getTWAP)
  assert.throws(() => meanTick(0n, 10n ** 12n, 1800), e => e.code === 'TICK_OUT_OF_RANGE')
  assert.throws(() => meanTick(1, 2n, 1800), e => e.code === 'BAD_OBSERVATION_DATA')
})

test('Observe and OracleConsult disagreement is rejected', () => {
  rejects('TWAP_SOURCES_DISAGREE', snap({ consultTick: 13827 }))
  rejects('TWAP_SOURCES_DISAGREE', snap({ consultTick: undefined }))
})

test('token order and decimals: pool ratio -> Cribb price (ugnot per whole token * 1e6)', () => {
  // wugnot is token0 with 0 decimals and 1 base unit = 1 ugnot, so price = 10^token1Decimals * 1e6 / 1.0001^tick.
  assert.equal(priceFromTick(13826, 6), 250942644329n) // exact floor (checked with exact rational arithmetic)
  assert.equal(priceFromTick(0, 6), 1000000000000n) // 1 token = 1 GNOT
  assert.equal(priceFromTick(0, 0), 1000000n) // wugnot-like: the stored market price
  assert.equal(priceFromTick(-13826, 6), 3984974346111n) // negative tick branch, exact floor of 1e12 * 1.0001^13826
  // inverse relation: tick -t is the reciprocal of tick t (within one unit of rounding)
  const a = priceFromTick(13826, 6), b = priceFromTick(-13826, 6)
  assert.ok(a * b / 10n ** 12n >= 10n ** 12n - 2n * 10n ** 6n && a * b / 10n ** 12n <= 10n ** 12n)
  // decimals shift the price by exactly 10^difference
  assert.equal(priceFromTick(13826, 7) / 10n, priceFromTick(13826, 6))
  // the naive USD-style formula would be 10^6 times too high for a 0-decimal collateral; here decimals are explicit
  const ratio = priceFromTick(13826, 6) / priceFromTick(13826, 0)
  assert.ok(ratio >= 1000000n && ratio <= 1000005n) // 10^6 apart (the unit error the Phase 2 audit found), up to rounding
  // rounds down: never overvalues collateral
  assert.ok(priceFromTick(1, 0) < 1000000n && priceFromTick(1, 0) === 999900n)
})

test('invalid or out-of-range prices are rejected', () => {
  assert.throws(() => priceFromTick(887273, 6), e => e.code === 'TICK_OUT_OF_RANGE')
  assert.throws(() => priceFromTick(1.5, 6), e => e.code === 'TICK_OUT_OF_RANGE')
  assert.throws(() => priceFromTick(0, 18), e => e.code === 'PRICE_OUT_OF_RANGE') // 1e24 > uint64
  assert.throws(() => priceFromTick(200000, 0), e => e.code === 'PRICE_OUT_OF_RANGE') // rounds to zero
  assert.throws(() => priceFromTick(0, -1), e => e.code === 'BAD_PARAMETER')
  assert.throws(() => priceFromTick(0, 31), e => e.code === 'BAD_PARAMETER')
})

test('insufficient pool liquidity and spot divergence are rejected', () => {
  rejects('INSUFFICIENT_POOL_LIQUIDITY', snap({ liquidity: 999n }))
  rejects('INSUFFICIENT_POOL_LIQUIDITY', snap({ liquidity: 0n }))
  rejects('INSUFFICIENT_POOL_LIQUIDITY', snap({ liquidity: 5000000 })) // not a BigInt
  assert.equal(evaluateTwap(snap({ liquidity: 1000n }), P).currentLiquidity, '1000') // floor is inclusive
  rejects('TWAP_SPOT_DIVERGENCE', snap({ spotTick: 13826 + 51 }))
  assert.equal(evaluateTwap(snap({ spotTick: 13826 - 50 }), P).tick, 13826)
  assert.throws(() => evaluateTwap(snap(), { ...P, minPoolLiquidity: 0n }), e => e.code === 'BAD_PARAMETER')
})

test('harmonic mean liquidity: floor is inclusive, below it is rejected, result carries both liquidity figures by unambiguous name', () => {
  const r = evaluateTwap(snap({ harmonicMeanLiquidity: 2000n }), P) // exactly at the floor
  assert.deepEqual([r.currentLiquidity, r.harmonicMeanLiquidity], ['5000000', '2000'])
  assert.equal('liquidity' in r, false) // the ambiguous legacy name is gone
  rejects('INSUFFICIENT_HARMONIC_MEAN_LIQUIDITY', snap({ harmonicMeanLiquidity: 1999n }))
  rejects('INSUFFICIENT_HARMONIC_MEAN_LIQUIDITY', snap({ harmonicMeanLiquidity: 1n }))
})

test('harmonic mean liquidity: missing, zero, negative or malformed values are rejected as invalid data', () => {
  for (const v of [undefined, null, 0n, -1n, -2000n, 4000000, '4000000', 4e6, NaN, {}]) rejects('INVALID_HARMONIC_MEAN_LIQUIDITY', snap({ harmonicMeanLiquidity: v }))
  const noHml = snap(); delete noHml.harmonicMeanLiquidity
  rejects('INVALID_HARMONIC_MEAN_LIQUIDITY', noHml)
  // the threshold itself must be a positive BigInt: a number, zero or negative is a programming error, never "no limit"
  for (const v of [undefined, 0n, -1n, 2000, '2000']) assert.throws(() => evaluateTwap(snap(), { ...P, minHarmonicMeanLiquidity: v }), e => e.code === 'BAD_PARAMETER', String(v))
})

test('harmonic mean liquidity is compared exactly (BigInt), including values beyond Number precision', () => {
  const big = 2n ** 100n
  const p = { ...P, minHarmonicMeanLiquidity: big }
  assert.equal(evaluateTwap(snap({ harmonicMeanLiquidity: big }), p).harmonicMeanLiquidity, String(big))
  rejects('INSUFFICIENT_HARMONIC_MEAN_LIQUIDITY', snap({ harmonicMeanLiquidity: big - 1n }), p) // differs from the floor by 1, invisible to a float
})

test('current liquidity and harmonic mean liquidity are enforced independently', () => {
  // deep history but drained right now: current liquidity alone rejects
  rejects('INSUFFICIENT_POOL_LIQUIDITY', snap({ liquidity: 999n, harmonicMeanLiquidity: 4000000n }))
  // deep right now (e.g. liquidity just added) but historically thin: harmonic mean alone rejects
  rejects('INSUFFICIENT_HARMONIC_MEAN_LIQUIDITY', snap({ liquidity: 5000000n, harmonicMeanLiquidity: 1999n }))
  // one passing never satisfies the other, in either direction and with either floor swapped
  rejects('INSUFFICIENT_POOL_LIQUIDITY', snap({ liquidity: 1500n, harmonicMeanLiquidity: 4000000n }), { ...P, minPoolLiquidity: 2000n, minHarmonicMeanLiquidity: 1000n })
  assert.equal(evaluateTwap(snap({ liquidity: 1500n, harmonicMeanLiquidity: 2500n }), { ...P, minPoolLiquidity: 1000n, minHarmonicMeanLiquidity: 2000n }).tick, 13826)
  // a missing/zero current liquidity is not rescued by a healthy harmonic mean
  rejects('INSUFFICIENT_POOL_LIQUIDITY', snap({ liquidity: 0n }))
  rejects('INSUFFICIENT_POOL_LIQUIDITY', snap({ liquidity: undefined }))
})

test('freshness boundaries: newest observation age is inclusive at the limit and exact around it', () => {
  const at = age => snap({ nowSec: 1796893774 + age })
  assert.equal(evaluateTwap(at(0), P).newestAgeSec, 0) // observed in the same second as chain time
  assert.equal(evaluateTwap(at(MAXAGE - 1), P).newestAgeSec, MAXAGE - 1)
  assert.equal(evaluateTwap(at(MAXAGE), P).newestAgeSec, MAXAGE) // exactly the limit passes
  rejects('STALE_NEWEST_OBSERVATION', at(MAXAGE + 1)) // one second beyond fails
  rejects('OBSERVATION_IN_FUTURE', at(-1)) // newest observation one second after chain time
  // maxNewestAgeSec equal to lookbackSec is the loosest allowed; anything above is a parameter error
  const loose = { ...P, maxNewestAgeSec: LOOK }
  assert.equal(evaluateTwap(snap({ nowSec: 1796893774 + LOOK }), { ...loose }).newestAgeSec, LOOK)
  assert.throws(() => evaluateTwap(snap(), { ...P, maxNewestAgeSec: LOOK + 1 }), e => e.code === 'BAD_PARAMETER')
  // 'a quiet pool': the newest observation is old, so a perfectly valid-looking carried-forward TWAP must not pass
  rejects('STALE_NEWEST_OBSERVATION', snap({ nowSec: 1796893774 + 5000 }))
})

test('coverage boundaries: oldest initialized observation may equal the target but not follow it', () => {
  const target = NOW - LOOK // 1796892282
  const withOldest = t => snap({ observations: [obs(0, t), obs(1, 1796893000), obs(2, 1796893774), ...unusedSlots(3)] })
  assert.equal(evaluateTwap(withOldest(target), P).oldestTimestamp, target) // exactly at the target is covered
  assert.equal(evaluateTwap(withOldest(target - 1), P).oldestTimestamp, target - 1)
  rejects('INSUFFICIENT_HISTORY', withOldest(target + 1)) // one second short
})

test('coverage: uninitialized slots (timestamp 1, or any timestamp) never count as history, and cardinalityNext is not history', () => {
  // only one real observation; everything else is uninitialized padding with old-looking timestamps that would "cover" the target
  const onlyNew = snap({ observations: [obs(0, 1, 0n, false), obs(1, 1, 0n, false), obs(2, 1796893774), ...unusedSlots(3)] })
  rejects('INSUFFICIENT_HISTORY', onlyNew)
  // an uninitialized slot carrying a plausible old timestamp is skipped, not trusted
  const fakeOld = snap({ observations: [obs(0, 1796000000, 7n, false), obs(1, 1796893000), obs(2, 1796893774), ...unusedSlots(3)] })
  rejects('INSUFFICIENT_HISTORY', fakeOld)
  // a cursor slot that is uninitialized can never be the newest observation, even if an older slot is fresh enough
  rejects('NEWEST_OBSERVATION_MISSING', snap({ observations: [obs(0, 1796880000), obs(1, 1796893700), obs(2, 1796893774, 0n, false), ...unusedSlots(3)] }))
  // an initialized slot that is NOT the cursor slot is never accepted as the newest observation
  rejects('NEWEST_OBSERVATION_MISSING', snap({ index: 1, observations: [obs(0, 1796893774), obs(1, 1, 0n, false), obs(2, 1796880000), ...unusedSlots(3)] }))
})

test('a valid Observe/OracleConsult result never bypasses a failed freshness or coverage check', () => {
  // Observe and OracleConsult agree (tick 13826) and liquidity is healthy in every case below; the observation checks still decide.
  const consistent = o => snap({ cumulatives: [54974148580n, 54999035380n], consultTick: 13826, liquidity: 9n ** 30n, harmonicMeanLiquidity: 9n ** 30n, ...o })
  rejects('STALE_NEWEST_OBSERVATION', consistent({ nowSec: NOW + 3000 }))
  rejects('INSUFFICIENT_HISTORY', consistent({ observations: [obs(0, 1796893000), obs(1, 1796893774), ...unusedSlots(2)], index: 1 }))
  rejects('NEWEST_OBSERVATION_MISSING', consistent({ observations: [obs(0, 1796880000), obs(1, 1796889369)] }))
  rejects('OBSERVATIONS_MISORDERED', consistent({ observations: [obs(0, 1796880000), obs(1, 1796894000), obs(2, 1796893774), ...unusedSlots(3)] }))
  // and the observation failure is reported first even when the consult data is ALSO wrong: coverage is not a late afterthought
  rejects('STALE_NEWEST_OBSERVATION', consistent({ nowSec: NOW + 3000, consultTick: 1, liquidity: 0n, harmonicMeanLiquidity: 0n }))
  rejects('INSUFFICIENT_HISTORY', consistent({ observations: [obs(0, 1796893000), obs(1, 1796893774), ...unusedSlots(2)], index: 1, consultTick: 1, harmonicMeanLiquidity: 0n }))
})

// ---- integration with the existing decision logic (jump limit, bounds, reporter and quorum safeguards) ----
const T = 'gno.land/r/gnoswap/gns.GNS', ME = 'g1reporter'
const asset = { marketId: 1, tokenKey: T, source: 'onchain-twap', decimals: 6, minPrice: '100000000000', maxPrice: '900000000000', minChangeBps: 50, pool: { path: `${WUGNOT_KEY}:${T}:3000`, lookbackSec: LOOK, maxNewestAgeSec: MAXAGE, minPoolLiquidity: '1000', minHarmonicMeanLiquidity: '2000', maxSpotDivergenceTicks: 50 } }
const cfg = { assets: [asset], reporter: ME, chainId: 'dev', dryRun: true, maxSeriesAgeSec: 15300, maxBlockAgeSec: 120, runIntervalBlocks: 100n, maxMarketPriceAgeBlocks: 720n, maxMarketJumpBps: 2000n, requireSoleReporter: true }
const market = (o = {}, c = {}) => ({ id: 1, path: T, cfg: { collateralDecimals: 6n, maxPriceAgeBlocks: 600n, maxPriceJumpBps: 1000n, ...c }, oracle: { hasPrice: false, price: null, priceHeight: null, tripped: false, minQuorum: 1n, ...o } })
const oracle = (price = null, height = null, reporter = ME) => ({ reporters: [{ reporter, price, height, fresh: null }] })
const twap = () => evaluateTwap(snap(), P)
const ev = (x = {}) => evaluate({ asset, quote: undefined, prices: new Map(), twap: twap(), market: market(), oracle: oracle(), height: 1000n, reporter: ME, cfg, now: 0, ...x })
const evRejects = (code, x) => assert.throws(() => ev(x), e => e.code === code, code)

test('evaluate accepts a valid on-chain TWAP price and applies the existing safeguards', () => {
  const d = ev()
  assert.deepEqual([d.action, d.price, d.twapTick, d.spotTick], ['submit', 250942644329n, 13826, 13826])
  evRejects('TWAP_MISSING', { twap: undefined })
  evRejects('PRICE_DEVIATION', { market: market({ hasPrice: true, price: 400000000000n }) }) // excessive movement vs the last accepted price
  evRejects('PRICE_OUT_OF_BOUNDS', { asset: { ...asset, minPrice: '300000000000' } })
  evRejects('PRICE_OUT_OF_BOUNDS', { asset: { ...asset, maxPrice: '200000000000' } })
  evRejects('REPORTER_NOT_AUTHORIZED', { oracle: oracle(null, null, 'g1other') })
  evRejects('QUORUM_UNREACHABLE', { market: market({ minQuorum: 3n }) })
  evRejects('ORACLE_TRIPPED', { market: market({ tripped: true }) })
  evRejects('COMPETING_FRESH_REPORTER', { oracle: { reporters: [{ reporter: ME, price: null, height: null }, { reporter: 'g1other', price: 5n, height: 990n }] } })
  evRejects('UNSAFE_MARKET_CONFIG', { market: market({}, { maxPriceAgeBlocks: 10n ** 9n }) })
  // wrong market/token/decimals/pool
  evRejects('TOKEN_MISMATCH', { market: { ...market(), path: 'gno.land/r/evil/gns.GNS' } })
  evRejects('TOKEN_MISMATCH', { asset: { ...asset, pool: { ...asset.pool, path: `gno.land/r/other.tok:${T}:3000` } } })
  evRejects('DECIMALS_MISMATCH', { market: market({}, { collateralDecimals: 8n }) })
  evRejects('DECIMALS_MISMATCH', { twap: { ...twap(), token1Decimals: 0 } })
})

const wire = (over = {}) => {
  const calls = { submit: 0, api: 0 }
  const chain = {
    status: async () => ({ chainId: 'dev', height: 1000n, blockTime: NOW * 1000 }),
    market: async () => market(), oracle: async () => oracle(),
    poolSnapshot: async () => snap(), ...over,
  }
  const signer = { submitPrice: async () => { calls.submit++; throw new Error('must not be called') } }
  const http = { fetchFn: async () => { calls.api++; throw new Error('the API must not be contacted') }, retries: 0 }
  return { calls, chain, signer, http }
}

test('shadow-mode log carries current and harmonic mean liquidity under unambiguous names', async () => {
  const { chain, signer, http } = wire()
  const logs = []
  await run({ cfg: { ...cfg, dryRun: true }, chain, signer, http, log: l => logs.push(l), now: () => NOW * 1000 })
  assert.deepEqual([logs[0].currentLiquidityRaw, logs[0].harmonicMeanLiquidityRaw], ['5000000', '4000000'])
  assert.equal('liquidityRaw' in logs[0], false)
})

test('a pool below the harmonic mean floor never reaches the signer, even with dryRun off', async () => {
  const { calls, chain, signer, http } = wire({ poolSnapshot: async () => snap({ harmonicMeanLiquidity: 1999n }) })
  const logs = []
  const sum = await run({ cfg: { ...cfg, dryRun: false }, chain, signer, http, log: l => logs.push(l), now: () => NOW * 1000 })
  assert.deepEqual([sum.errors, logs[0].reason, calls.submit], [1, 'INSUFFICIENT_HARMONIC_MEAN_LIQUIDITY', 0])
})

test('shadow mode never submits and never contacts the mainnet API', async () => {
  const { calls, chain, signer, http } = wire()
  const logs = []
  const sum = await run({ cfg: { ...cfg, dryRun: true }, chain, signer, http, log: l => logs.push(l), now: () => NOW * 1000 })
  assert.deepEqual([sum.checked, sum.accepted, sum.submitted, sum.errors], [1, 1, 0, 0])
  assert.deepEqual([calls.submit, calls.api], [0, 0])
  assert.equal(logs[0].status, 'DRY_RUN')
  assert.deepEqual([logs[0].source, logs[0].referenceOnly, logs[0].price], ['gnoswap-onchain-twap', false, 250942644329n])
})

test('pool reader validates parameters and run fails closed when RPC is unavailable', async () => {
  const { makeChain } = await import('../src/chain.js')
  const real = makeChain({
    rpcUrl: 'http://127.0.0.1:1',
    realm: 'r',
    http: { retries: 0 },
  })

  await assert.rejects(
    real.poolSnapshot(),
    e => e.code === 'BAD_PARAMETER',
  )

  const { calls, chain, signer, http } = wire({
    poolSnapshot: real.poolSnapshot,
  })
  const logs = []

  const sum = await run({
    cfg,
    chain,
    signer,
    http,
    log: l => logs.push(l),
    now: () => NOW * 1000,
  })

  assert.deepEqual(
    [sum.submitted, sum.errors, logs[0].status, logs[0].reason, calls.submit],
    [0, 1, 'UNHEALTHY', 'FETCH_FAILED', 0],
  )
})

test('a rejected TWAP never reaches the signer, even with dryRun off', async () => {
  const { calls, chain, signer, http } = wire({ poolSnapshot: async () => snap({ consultTick: 1 }) })
  const logs = []
  const sum = await run({ cfg: { ...cfg, dryRun: false }, chain, signer, http, log: l => logs.push(l), now: () => NOW * 1000 })
  assert.deepEqual([sum.errors, logs[0].reason, calls.submit], [1, 'TWAP_SOURCES_DISAGREE', 0])
})

// ---- configuration ----
const pol = { meaning: 'raw pool liquidity L', evidence: 'https://example/evidence', verifiedBy: 'op', verifiedAt: '2026-12-10' }
const ver = { tokenKey: T, decimals: 6, marketCollateralMatches: true, intendedAsset: 'GNS', checkedBy: 'op', checkedAt: '2026-12-10' }
const good = () => ({ enabled: true, source: 'onchain-twap', tokenKey: T, marketId: 1, decimals: 6, minPrice: '1', maxPrice: '2', minChangeBps: 50, onyxVerification: { ...ver },
  pool: { path: `${WUGNOT_KEY}:${T}:3000`, lookbackSec: 1800, maxNewestAgeSec: 900, minPoolLiquidity: '1000', minHarmonicMeanLiquidity: '2000', maxSpotDivergenceTicks: 50, policy: { ...pol } } })
const env = { CHAIN_ID: 'onyx-1', RPC_URL: 'u', REALM: 'r', REPORTER_ADDRESS: 'g1' }
const load = (a, e = env) => loadConfig(e, () => JSON.stringify({ assets: [a] }))

test('config: an on-chain TWAP asset needs no mainnet-reference acceptance and no quote', () => {
  const c = load(good())
  assert.deepEqual([c.idle, c.dryRun, c.assets.length], [false, true, 1])
})

test('config fails closed for on-chain TWAP assets', () => {
  const bad = (mut, re) => assert.throws(() => load((() => { const a = good(); mut(a); return a })()), re)
  bad(a => { a.pool = undefined }, /pool settings are required/)
  bad(a => { a.pool.path = `gno.land/r/other.tok:${T}:3000` }, /pool\.path must be/)
  bad(a => { a.pool.path = `${WUGNOT_KEY}:gno.land/r/evil/gns.GNS:3000` }, /pool\.path must be/)
  bad(a => { a.pool.path = `${WUGNOT_KEY}:${T}:fee` }, /pool\.path must be/)
  bad(a => { a.pool.lookbackSec = 0 }, /lookbackSec/)
  bad(a => { a.pool.maxNewestAgeSec = 3600 }, /maxNewestAgeSec <= lookbackSec/)
  bad(a => { a.pool.minPoolLiquidity = '0' }, /minPoolLiquidity/)
  bad(a => { a.pool.minPoolLiquidity = undefined }, /minPoolLiquidity/)
  // the historical harmonic mean floor is its own required setting; it is never defaulted from, or confused with, minPoolLiquidity
  for (const v of [undefined, null, '0', '-5', '1.5', '', 'abc', 2000, ' 2000']) bad(a => { a.pool.minHarmonicMeanLiquidity = v }, /minHarmonicMeanLiquidity/)
  bad(a => { delete a.pool.minHarmonicMeanLiquidity }, /minHarmonicMeanLiquidity/)
  bad(a => { a.pool.maxSpotDivergenceTicks = undefined }, /maxSpotDivergenceTicks/)
  bad(a => { a.pool.policy = undefined }, /pool\.policy/)
  bad(a => { a.pool.policy.evidence = '' }, /pool\.policy/)
  bad(a => { a.onyxVerification.marketCollateralMatches = false }, /onyxVerification/)
  bad(a => { a.source = 'twap' }, /source must be/)
  // mixing in an API asset brings back the mainnet-reference acceptance
  const api = { enabled: true, sourcePath: 'p', tokenKey: 'k', marketId: 2, decimals: 6, sourceDecimals: 6, minLiquidity: '1', liquidityPolicy: pol, onyxVerification: { ...ver, tokenKey: 'k' }, minPrice: '1', maxPrice: '2', minChangeBps: 50 }
  const file = JSON.stringify({ quote: { sourcePath: 'q', minLiquidity: '1', liquidityPolicy: pol }, assets: [good(), api] })
  assert.throws(() => loadConfig(env, () => file), /ACCEPT_MAINNET_REFERENCE/)
})
