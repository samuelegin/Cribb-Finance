import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluate } from '../src/evaluate.js'
import { parsePrices } from '../src/gnoswap.js'
import { cribbPrice, parseDecimal } from '../src/price.js'
import { getJson } from '../src/chain.js'
import { run } from '../src/run.js'
import { loadConfig } from '../src/config.js'

const NOW = Date.parse('2026-12-06T16:00:00Z')
const T = 'gno.land/r/gnoswap/gns.GNS', Q = 'gno.land/r/gnoland/wugnot.wugnot', ME = 'g1reporter'
const entry = (path, usd, extra = {}) => ({ path, usd, priceGradeType: 'ORACLE', liquidity: '200000.5', last7d: [{ time: '2026-12-06T15:59:52Z' }], ...extra })
const asset = { marketId: 1, tokenKey: T, sourcePath: T, decimals: 6, minLiquidity: '100000', minPrice: '100000000000', maxPrice: '900000000000', minChangeBps: 50 }
const cfg = { assets: [asset], quote: { sourcePath: Q, minLiquidity: '100000' }, reporter: ME, chainId: 'dev', dryRun: false, freshnessMode: 'series-heartbeat', maxSeriesAgeSec: 15300, maxBlockAgeSec: 120, runIntervalBlocks: 100n, maxMarketPriceAgeBlocks: 720n, maxMarketJumpBps: 2000n }
const PRICE = 250000000000n
const prices = (t = {}, q = {}) => new Map([[T, entry(T, '0.01', t)], [Q, entry(Q, '0.04', q)]])
const market = (o = {}, c = {}) => ({ id: 1, path: T, cfg: { collateralDecimals: 6n, maxPriceAgeBlocks: 600n, maxPriceJumpBps: 1000n, ...c }, oracle: { hasPrice: false, price: null, priceHeight: null, tripped: false, minQuorum: 1n, usable: true, ...o } })
const oracle = (price = null, height = null, reporter = ME) => ({ reporters: [{ reporter, price, height, fresh: null }] })
const ev = (x = {}) => evaluate({ asset, quote: cfg.quote, prices: prices(), market: market(), oracle: oracle(), height: 1000n, reporter: ME, cfg, now: NOW, ...x })
const rejects = (code, x) => assert.throws(() => ev(x), e => e.code === code)

test('valid price is accepted and converted exactly', () => {
  assert.deepEqual([ev().action, ev().price], ['submit', PRICE])
  assert.equal(cribbPrice(parseDecimal('0.009200585895'), parseDecimal('0.03759045019123307')), 244758598212n)
})
test('API rejections', () => {
  rejects('NO_ORACLE_PRICE', { prices: new Map() })
  rejects('GRADE_NOT_ORACLE', { prices: prices({ priceGradeType: 'INFORMATIONAL' }) })
  rejects('GRADE_NOT_ORACLE', { prices: prices({}, { priceGradeType: 'NONE' }) })
  rejects('INSUFFICIENT_LIQUIDITY', { prices: prices({ liquidity: '5' }) })
  rejects('LIQUIDITY_UNAVAILABLE', { prices: prices({ liquidity: undefined }) })
  rejects('STALE_OBSERVATION', { now: NOW + 86400000 })
  rejects('NO_OBSERVATION_TIME', { cfg: { ...cfg, freshnessMode: 'strict' } })
  for (const usd of ['0', '-1', '', '1e5']) rejects('BAD_PRICE', { prices: prices({ usd }) })
  assert.throws(() => parsePrices({ data: 'x' }), /API_MALFORMED/)
})
test('chain rejections', () => {
  rejects('TOKEN_MISMATCH', { market: { ...market(), path: 'gno.land/r/evil/gns.GNS' } })
  rejects('DECIMALS_MISMATCH', { market: market({}, { collateralDecimals: 8n }) })
  rejects('REPORTER_NOT_AUTHORIZED', { oracle: oracle(null, null, 'g1other') })
  rejects('QUORUM_UNREACHABLE', { market: market({ minQuorum: 3n }) })
  rejects('UNSAFE_MARKET_CONFIG', { market: market({}, { maxPriceAgeBlocks: 10n ** 9n }) })
  rejects('ORACLE_TRIPPED', { market: market({ tripped: true }) })
  rejects('PRICE_DEVIATION', { market: market({ hasPrice: true, price: 400000000000n }) })
  rejects('PRICE_OUT_OF_BOUNDS', { prices: prices({ usd: '1' }) })
})
test('no duplicate update while the observation is recent; heartbeat when due', () => {
  assert.equal(ev({ oracle: oracle(PRICE, 990n) }).action, 'skip')
  assert.equal(ev({ oracle: oracle(PRICE, 600n) }).action, 'submit')
})
test('timeouts retry a bounded number of times', async () => {
  let n = 0
  const fetchFn = async () => { n++; throw Object.assign(new Error('x'), { name: 'TimeoutError' }) }
  await assert.rejects(getJson('u', {}, { fetchFn, backoffMs: 1 }), /FETCH_FAILED: timeout/)
  assert.equal(n, 3)
})

test('config fails closed', async () => {
  const file = JSON.stringify({ quote: { sourcePath: 'q', minLiquidity: '1', liquidityPolicy: { meaning: 'm', evidence: 'e', verifiedBy: 'b', verifiedAt: 'a' } }, assets: [] })
  const env = { CHAIN_ID: 'onyx-1', RPC_URL: 'u', REALM: 'r', REPORTER_ADDRESS: 'g1' }
  assert.throws(() => loadConfig(env, () => file), /ACCEPT_MAINNET_REFERENCE/)
  const c = loadConfig({ ...env, ACCEPT_MAINNET_REFERENCE: 'true' }, () => file)
  assert.deepEqual([c.dryRun, c.freshnessMode], [true, 'strict'])
})

test('shipped assets.json enables nothing and cannot be turned into a running config by accident', async () => {
  const { readFileSync } = await import('node:fs')
  const f = JSON.parse(readFileSync(new URL('../assets.json', import.meta.url), 'utf8'))
  assert.equal(f.assets.length, 1); assert.equal(f.assets.every(a => a.enabled === false), true)
  assert.throws(() => loadConfig({ CHAIN_ID: 'onyx-1', RPC_URL: 'u', REALM: 'r', REPORTER_ADDRESS: 'g1', ACCEPT_MAINNET_REFERENCE: 'true' }), /quote: set minLiquidity/)
})
test('enabling an asset requires liquidity attestation, onyx verification and distinct source/registry paths', () => {
  const pol = { meaning: 'm', evidence: 'https://e', verifiedBy: 'op', verifiedAt: '2026-12-06' }
  const ver = { tokenKey: 'k', decimals: 6, marketCollateralMatches: true, intendedAsset: 'GNS', checkedBy: 'op', checkedAt: '2026-12-06' }
  const good = { enabled: true, sourcePath: 'gno.land/r/x/gns', tokenKey: 'k', marketId: 1, decimals: 6, minLiquidity: '1', liquidityPolicy: pol, onyxVerification: ver, minPrice: '1', maxPrice: '2', minChangeBps: 50 }
  const env = { CHAIN_ID: 'onyx-1', RPC_URL: 'u', REALM: 'r', REPORTER_ADDRESS: 'g1', ACCEPT_MAINNET_REFERENCE: 'true' }
  const load = a => loadConfig(env, () => JSON.stringify({ quote: { sourcePath: 'q', minLiquidity: '1', liquidityPolicy: pol }, assets: [a] }))
  assert.equal(load(good).assets.length, 1)
  assert.throws(() => load({ ...good, liquidityPolicy: { ...pol, evidence: '' } }), /liquidityPolicy/)
  assert.throws(() => load({ ...good, liquidityPolicy: null }), /liquidityPolicy/)
  assert.throws(() => load({ ...good, onyxVerification: { ...ver, marketCollateralMatches: false } }), /onyxVerification/)
  assert.throws(() => load({ ...good, onyxVerification: { ...ver, decimals: 8 } }), /onyxVerification/)
  assert.throws(() => load({ ...good, onyxVerification: null }), /onyxVerification/)
  assert.throws(() => load({ ...good, sourcePath: null }), /sourcePath/)
  assert.throws(() => load({ ...good, minLiquidity: null }), /minLiquidity/)
  assert.throws(() => loadConfig({ ...env, ACCEPT_MAINNET_REFERENCE: 'false' }, () => JSON.stringify({ quote: { sourcePath: 'q', minLiquidity: '1', liquidityPolicy: pol }, assets: [good] })), /ACCEPT_MAINNET_REFERENCE/)
})
