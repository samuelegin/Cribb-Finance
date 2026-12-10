import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from './sim.mjs'
import { run } from '../src/run.js'
import { evaluate } from '../src/evaluate.js'
import { medianOf, expectedAggregate, verifyAggregate, isFresh } from '../src/verify.js'

const NOW = Date.parse('2026-12-06T16:00:00Z')
const T = 'gno.land/r/gnoswap/gns.GNS', SRC_T = 'src/gns', SRC_Q = 'src/wugnot', ME = 'g1reporter'
const entry = (path, usd) => ({ path, usd, priceGradeType: 'ORACLE', liquidity: '200000.5', last7d: [{ time: '2026-12-06T15:59:52Z' }] })
const asset = { marketId: 1, tokenKey: T, sourcePath: SRC_T, decimals: 6, sourceDecimals: 6, minLiquidity: '100000', minPrice: '100000000000', maxPrice: '900000000000', minChangeBps: 50 }
const baseCfg = { assets: [asset], quote: { sourcePath: SRC_Q, minLiquidity: '100000' }, reporter: ME, chainId: 'dev', dryRun: false, freshnessMode: 'series-heartbeat', maxSeriesAgeSec: 15300, maxBlockAgeSec: 120, runIntervalBlocks: 100n, maxMarketPriceAgeBlocks: 720n, maxMarketJumpBps: 2000n, requireSoleReporter: true }
const PRICE = 250000000000n   // 0.01 / 0.04 GNOT per token * 1e12
const body = { message: 'Success', data: [entry(SRC_T, '0.01'), entry(SRC_Q, '0.04')] }
const http = { fetchFn: async () => ({ ok: true, json: async () => body }) }

function world({ reporters = [ME], others = {}, simOpts = {}, cfg = {}, signer } = {}) {
  const sim = new Sim({ reporters, path: T, blockTime: NOW, ...simOpts })
  for (const [r, [price, height]] of Object.entries(others)) sim.setObservation(r, price, height)
  const logs = []
  const sg = signer ? signer(sim) : { submitPrice: async (_, p) => { sim.submit(ME, p); return { hash: 'H' } } }
  const go = () => run({ cfg: { ...baseCfg, ...cfg }, chain: sim.chain(), signer: sg, http, now: () => NOW, log: o => logs.push(o) })
  return { sim, logs, go }
}
const last = w => w.logs.at(-1)

// ---- medianOf: the vectors of the Gno tests (cribb_test.gno) ----
test('medianOf follows the contract rounding', () => {
  const m = a => medianOf(a.map(BigInt))
  assert.equal(m([5]), 5n); assert.equal(m([4, 1, 3]), 3n); assert.equal(m([1, 2]), 1n); assert.equal(m([1, 3]), 2n)
  assert.equal(m([10, 40, 20, 30]), 25n)
  const max = 18446744073709551615n
  assert.equal(medianOf([max, max]), max); assert.equal(medianOf([max - 1n, max]), max - 1n)
  assert.throws(() => medianOf([]))
  for (const set of [[7n, 9n, 100n, 3n], [1n, 2n, 3n, 4n, 5n, 6n], [8n]]) assert.equal(medianOf(set), Sim.median(set))
})

test('freshness boundary matches the contract: age == maxAge is fresh, maxAge+1 is stale, future is not counted', () => {
  assert.equal(isFresh({ price: 1n, height: 400n }, 1000n, 600n), true)
  assert.equal(isFresh({ price: 1n, height: 399n }, 1000n, 600n), false)
  assert.equal(isFresh({ price: 1n, height: 1001n }, 1000n, 600n), false)
  assert.equal(isFresh({ price: 0n, height: 1000n }, 1000n, 600n), false)
  assert.equal(isFresh({ price: null, height: null }, 1000n, 600n), false)
})

// ---- 1. One fresh reporter ----
test('one fresh reporter: aggregate equals the submitted price, CONFIRMED', async () => {
  const w = world()
  const s = await w.go()
  assert.deepEqual([s.confirmed, s.errors], [1, 0])
  assert.equal(last(w).status, 'CONFIRMED')
  assert.deepEqual([last(w).aggregate, last(w).freshReporters], [PRICE, 1])
  assert.equal(w.sim.price, PRICE)
})

// ---- 2. Two fresh reporters with different prices ----
test('two fresh reporters, different prices: median differs from our price, NOT confirmed', async () => {
  const w = world({ reporters: [ME, 'g1other'], others: { g1other: [240000000000n, 995n] }, cfg: { requireSoleReporter: false } })
  const s = await w.go()
  assert.deepEqual([s.confirmed, s.errors], [0, 1])
  assert.equal(last(w).reason, 'AGGREGATE_DIVERGES_FROM_INTENDED')
  assert.equal(w.sim.price, 245000000000n)       // the contract did aggregate: floor((240+250)/2)
  assert.match(last(w).detail, /245000000000 != submitted 250000000000/)
})
test('two fresh reporters, same price: CONFIRMED with freshReporters=2', async () => {
  const w = world({ reporters: [ME, 'g1other'], others: { g1other: [PRICE, 995n] }, cfg: { requireSoleReporter: false } })
  await w.go()
  assert.equal(last(w).status, 'CONFIRMED'); assert.equal(last(w).freshReporters, 2)
})

// ---- 3. Three fresh reporters with conflicting prices ----
test('three fresh reporters, conflicting: ours is the middle value, aggregate == ours, CONFIRMED', async () => {
  const w = world({ reporters: [ME, 'g1a', 'g1b'], others: { g1a: [100000000000n, 990n], g1b: [900000000000n, 991n] }, cfg: { requireSoleReporter: false } })
  await w.go()
  assert.equal(last(w).status, 'CONFIRMED'); assert.equal(last(w).freshReporters, 3)
})
test('three fresh reporters, conflicting: two others outvote us, NOT confirmed', async () => {
  const w = world({ reporters: [ME, 'g1a', 'g1b'], others: { g1a: [120000000000n, 990n], g1b: [130000000000n, 991n] }, cfg: { requireSoleReporter: false } })
  const s = await w.go()
  assert.equal(s.confirmed, 0)
  assert.equal(last(w).reason, 'AGGREGATE_DIVERGES_FROM_INTENDED'); assert.equal(w.sim.price, 130000000000n)
})

// ---- 4. Unauthorized reporter ----
test('an unregistered reporter\'s fresh observation is ignored by the contract and by the verifier', async () => {
  const w = world({ others: { g1removed: [999999999999n, 999n] } })     // never registered (or removed): not in the registry
  await w.go()
  assert.equal(last(w).status, 'CONFIRMED'); assert.equal(w.sim.price, PRICE)
  const obs = [{ reporter: ME, price: 5n, height: 10n }, { reporter: 'g1removed', price: 1n, height: 10n }]
  const e = expectedAggregate({ observations: obs, authorized: new Set([ME]), now: 10n, maxAge: 5n, minQuorum: 1n })
  assert.deepEqual([e.count, e.median], [1, 5n])
})
test('RemoveReporter keeps the old observation in storage; re-adding the reporter revives it (documented hazard)', () => {
  const sim = new Sim({ reporters: ['g1admin', ME], path: T })
  sim.setObservation('g1admin', 111n, 1000n)
  sim.removeReporter('g1admin')
  assert.equal(sim.fresh(1000n).length, 0)
  sim.addReporter('g1admin')
  assert.deepEqual(sim.fresh(1000n), [111n])
})

// ---- 5. Stale reporter ----
test('a stale reporter observation does not take part', async () => {
  const w = world({ reporters: [ME, 'g1other'], others: { g1other: [100n, 1000n - 601n] } })     // age 601 > maxAge 600
  await w.go()
  assert.equal(last(w).status, 'CONFIRMED'); assert.equal(last(w).freshReporters, 1)
})
test('a fresh competing reporter blocks the submission before it is sent (sole-reporter policy)', async () => {
  const w = world({ reporters: [ME, 'g1other'], others: { g1other: [240000000000n, 995n] } })
  const s = await w.go()
  assert.deepEqual([s.errors, s.submitted, w.sim.obs.has(ME)], [1, 0, false])
  assert.equal(last(w).reason, 'COMPETING_FRESH_REPORTER')
})

// ---- 7. Broadcast succeeded but the aggregate did not move ----
test('quorum 2 with one fresh reporter: observation lands, aggregate does not, NOT confirmed', async () => {
  const w = world({ reporters: [ME, 'g1other'], simOpts: { quorum: 2n } })
  const s = await w.go()
  assert.deepEqual([s.submitted, s.confirmed, s.errors], [1, 0, 1])
  assert.equal(last(w).reason, 'QUORUM_NOT_MET'); assert.equal(w.sim.hasPrice, false)
})
test('broadcast lands but the median trips the breaker: price unchanged, NOT confirmed', async () => {
  const w = world({ reporters: [ME, 'g1other'], cfg: { requireSoleReporter: false } })
  w.sim.hasPrice = true; w.sim.price = PRICE; w.sim.priceHeight = 990n
  w.sim.setObservation('g1other', 1000000000000n, 995n)             // median(250, 1000) = 625 -> far outside 10%
  await w.go()
  assert.equal(last(w).reason, 'ORACLE_TRIPPED'); assert.equal(w.sim.price, PRICE); assert.equal(w.sim.tripped, true)
})
test('client error but the transaction did land: chain state decides, CONFIRMED', async () => {
  const w = world({ signer: sim => ({ submitPrice: async (_, p) => { sim.submit(ME, p); throw new Error('timeout waiting for commit') } }) })
  await w.go()
  assert.equal(last(w).status, 'CONFIRMED')
})
test('client error and nothing landed: TX_NOT_CONFIRMED', async () => {
  const w = world({ signer: () => ({ submitPrice: async () => { throw new Error('rejected') } }) })
  await w.go()
  assert.equal(last(w).reason, 'TX_NOT_CONFIRMED')
})

// ---- verifyAggregate on tampered chain state: each check can fail on its own ----
function settled() {
  const sim = new Sim({ reporters: [ME, 'g1other'], path: T })
  sim.setObservation('g1other', PRICE, 995n); sim.submit(ME, PRICE)
  const H = sim.height
  return { sim, H, args: () => ({ reporter: ME, intended: PRICE, sentFromHeight: 1000n, oracle: sim.oracleView(H), market: sim.marketView(H) }) }
}
test('verifyAggregate: untampered state is CONFIRMED', () => assert.equal(verifyAggregate(settled().args()).code, 'CONFIRMED'))
test('verifyAggregate: each failing check has its own code', () => {
  const t = (mutate, code) => { const s = settled(); const a = s.args(); mutate(a, s); assert.equal(verifyAggregate(a).code, code) }
  t(a => { a.market.oracle.priceHeight -= 1n }, 'AGGREGATE_NOT_UPDATED')
  t(a => { a.market.oracle.hasPrice = false }, 'AGGREGATE_NOT_UPDATED')
  t(a => { a.market.oracle.price += 1n }, 'AGGREGATE_MISMATCH')
  t(a => { a.market.oracle.tripped = true }, 'ORACLE_TRIPPED')
  t(a => { a.market.oracle.usable = false }, 'ORACLE_NOT_USABLE_AFTER_TX')
  t(a => { a.market.oracle.usable = null }, 'ORACLE_NOT_USABLE_AFTER_TX')
  t(a => { a.market.oracle.minQuorum = 3n }, 'QUORUM_NOT_MET')
  const other = a => a.oracle.reporters.find(r => r.reporter === 'g1other')
  t(a => { other(a).fresh = false }, 'FRESHNESS_DISAGREEMENT')
  t(a => { other(a).fresh = null }, 'FRESHNESS_DISAGREEMENT')
  t(a => { other(a).height = a.oracle.asOfHeight + 5n }, 'STATE_MOVED')
  t(a => { a.market.oracle.priceHeight = a.oracle.asOfHeight + 1n }, 'STATE_MOVED')
  t(a => { a.intended += 1n }, 'TX_NOT_CONFIRMED')
  t(a => { a.sentFromHeight = 10000n }, 'TX_NOT_CONFIRMED')
  t(a => { a.oracle.reporters = a.oracle.reporters.filter(r => r.reporter !== ME) }, 'TX_NOT_CONFIRMED')
  t(a => { a.market.oracle.price = a.market.oracle.price }, 'CONFIRMED')
})

// ---- evaluate(): projection and sole-reporter policy ----
test('evaluate reports the projected aggregate and counts competing reporters', () => {
  const sim = new Sim({ reporters: [ME, 'g1other'], path: T }); sim.setObservation('g1other', 240000000000n, 995n)
  const args = { asset, quote: baseCfg.quote, prices: new Map([[SRC_T, entry(SRC_T, '0.01')], [SRC_Q, entry(SRC_Q, '0.04')]]), market: sim.marketView(1000n), oracle: sim.oracleView(1000n), height: 1000n, reporter: ME, now: NOW }
  const d = evaluate({ ...args, cfg: { ...baseCfg, requireSoleReporter: false } })
  assert.deepEqual([d.otherFreshReporters, d.projectedAggregate], [1, 245000000000n])
  assert.throws(() => evaluate({ ...args, cfg: baseCfg }), e => e.code === 'COMPETING_FRESH_REPORTER')
})
