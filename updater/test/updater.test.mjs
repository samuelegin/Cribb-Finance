import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluate } from '../src/evaluate.js'
import { parsePrices } from '../src/gnoswap.js'
import { cribbPrice, parseDecimal } from '../src/price.js'
import { getJson } from '../src/chain.js'
import { run } from '../src/run.js'
import { loadConfig } from '../src/config.js'
import { spawnSync } from 'node:child_process'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const NOW = Date.parse('2026-12-06T16:00:00Z')
const T = 'gno.land/r/gnoswap/gns.GNS', Q = 'gno.land/r/gnoland/wugnot.wugnot', ME = 'g1reporter'
const entry = (path, usd, extra = {}) => ({ path, usd, priceGradeType: 'ORACLE', liquidity: '200000.5', last7d: [{ time: '2026-12-06T15:59:52Z' }], ...extra })
const asset = { marketId: 1, tokenKey: T, sourcePath: T, decimals: 6, sourceDecimals: 6, minLiquidity: '100000', minPrice: '100000000000', maxPrice: '900000000000', minChangeBps: 50 }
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
  const pol = { meaning: 'm', evidence: 'https://e', verifiedBy: 'op', verifiedAt: '2026-12-06' }
  const ver = { tokenKey: 'k', decimals: 6, marketCollateralMatches: true, intendedAsset: 'GNS', checkedBy: 'op', checkedAt: '2026-12-06' }
  const on = { enabled: true, sourcePath: 'gno.land/r/x/gns', tokenKey: 'k', marketId: 1, decimals: 6, sourceDecimals: 6, minLiquidity: '1', liquidityPolicy: pol, onyxVerification: ver, minPrice: '1', maxPrice: '2', minChangeBps: 50 }
  const file = JSON.stringify({ quote: { sourcePath: 'q', minLiquidity: '1', liquidityPolicy: pol }, assets: [on] })
  const env = { CHAIN_ID: 'onyx-1', RPC_URL: 'u', REALM: 'r', REPORTER_ADDRESS: 'g1' }
  assert.throws(() => loadConfig(env, () => file), /ACCEPT_MAINNET_REFERENCE/)
  const c = loadConfig({ ...env, ACCEPT_MAINNET_REFERENCE: 'true' }, () => file)
  assert.deepEqual([c.idle, c.dryRun, c.freshnessMode], [false, true, 'strict'])
})

const NULL_QUOTE = { sourcePath: null, minLiquidity: null, liquidityPolicy: { meaning: null, evidence: null, verifiedBy: null, verifiedAt: null } }
const IDLE = { idle: true, status: 'IDLE', reason: 'No assets enabled', assets: [] }

test('idle: zero enabled assets returns IDLE and needs no quote, API, RPC, reporter or wallet settings', () => {
  for (const assets of [[], [{ enabled: false, tokenKey: null }], [{ enabled: false }, { enabled: false, marketId: 1 }]]) {
    assert.deepEqual(loadConfig({}, () => JSON.stringify({ quote: NULL_QUOTE, assets })), IDLE)
  }
  assert.deepEqual(loadConfig({}, () => JSON.stringify({ assets: [] })), IDLE) // quote block absent entirely
})

test('enabled must be a strict boolean on every asset; malformed values throw, never read as disabled', () => {
  const bad = [{}, { enabled: undefined }, { enabled: 'true' }, { enabled: 'false' }, { enabled: 1 }, { enabled: 0 }, { enabled: null }, { enabled: [] }, { enabled: {} }, { enabled: 'yes' }]
  for (const a of bad) {
    assert.throws(() => loadConfig({}, () => JSON.stringify({ quote: NULL_QUOTE, assets: [a] })), /enabled must be true or false/, JSON.stringify(a))
    // also when mixed with an explicitly disabled asset, in either position
    assert.throws(() => loadConfig({}, () => JSON.stringify({ quote: NULL_QUOTE, assets: [{ enabled: false }, a] })), /enabled must be true or false/)
    assert.throws(() => loadConfig({}, () => JSON.stringify({ quote: NULL_QUOTE, assets: [a, { enabled: false }] })), /enabled must be true or false/)
  }
  for (const a of [null, 'x', 5, [], [true]]) assert.throws(() => loadConfig({}, () => JSON.stringify({ quote: NULL_QUOTE, assets: [a] })), /enabled must be true or false/)
  assert.throws(() => loadConfig({}, () => JSON.stringify({ quote: NULL_QUOTE, assets: [{ tokenKey: 'gno.land/r/x/gns.GNS', enabled: 'true' }] })), /assets\[0\] \(gno\.land\/r\/x\/gns\.GNS\): enabled must be true or false/)
  // a malformed flag next to a fully valid enabled asset still fails (does not just run the valid one)
  const pol = { meaning: 'm', evidence: 'https://e', verifiedBy: 'op', verifiedAt: '2026-12-06' }
  const ver = { tokenKey: 'k', decimals: 6, marketCollateralMatches: true, intendedAsset: 'GNS', checkedBy: 'op', checkedAt: '2026-12-06' }
  const good = { enabled: true, sourcePath: 'p', tokenKey: 'k', marketId: 1, decimals: 6, sourceDecimals: 6, minLiquidity: '1', liquidityPolicy: pol, onyxVerification: ver, minPrice: '1', maxPrice: '2', minChangeBps: 50 }
  const env = { CHAIN_ID: 'onyx-1', RPC_URL: 'u', REALM: 'r', REPORTER_ADDRESS: 'g1', ACCEPT_MAINNET_REFERENCE: 'true' }
  const q = { sourcePath: 'q', minLiquidity: '1', liquidityPolicy: pol }
  assert.throws(() => loadConfig(env, () => JSON.stringify({ quote: q, assets: [good, { ...good, marketId: 2, enabled: 'true' }] })), /enabled must be true or false/)
  assert.equal(loadConfig(env, () => JSON.stringify({ quote: q, assets: [good, { enabled: false }] })).assets.length, 1)
})
test('entrypoint: malformed enabled exits 1 (UNHEALTHY), not a silent IDLE', () => {
  const dir = mkdtempSync(join(tmpdir(), 'badflag-'))
  const f = join(dir, 'assets.json')
  writeFileSync(f, JSON.stringify({ quote: NULL_QUOTE, assets: [{ enabled: 'true' }] }))
  const idx = fileURLToPath(new URL('../src/index.js', import.meta.url))
  const r = spawnSync(process.execPath, [idx], { env: { PATH: process.env.PATH, ASSETS_FILE: f }, encoding: 'utf8' })
  assert.equal(r.status, 1)
  assert.match(r.stdout, /enabled must be true or false/); assert.doesNotMatch(r.stdout, /"IDLE"/)
})

test('idle: fail closed on a malformed assets list instead of idling', () => {
  assert.throws(() => loadConfig({}, () => JSON.stringify({ quote: NULL_QUOTE })), /assets must be an array/)
  assert.throws(() => loadConfig({}, () => JSON.stringify({ quote: NULL_QUOTE, assets: {} })), /assets must be an array/)
})

test('idle: entrypoint exits 0 with IDLE and never fetches, with an empty environment', () => {
  const dir = mkdtempSync(join(tmpdir(), 'idle-'))
  const f = join(dir, 'assets.json')
  writeFileSync(f, JSON.stringify({ quote: NULL_QUOTE, assets: [{ enabled: false }] }))
  const trap = new URL('./fetch-trap.mjs', import.meta.url).href
  const idx = fileURLToPath(new URL('../src/index.js', import.meta.url))
  const r = spawnSync(process.execPath, ['--import', trap, idx], { env: { PATH: process.env.PATH, ASSETS_FILE: f }, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  const line = JSON.parse(r.stdout.trim())
  assert.deepEqual([line.status, line.reason], ['IDLE', 'No assets enabled'])
  assert.doesNotMatch(r.stdout + r.stderr, /FATAL|UNHEALTHY|TRAP/)
})

test('idle: the shipped assets.json runs as a successful IDLE with an empty environment', () => {
  const idx = fileURLToPath(new URL('../src/index.js', import.meta.url))
  const trap = new URL('./fetch-trap.mjs', import.meta.url).href
  const r = spawnSync(process.execPath, ['--import', trap, idx], { env: { PATH: process.env.PATH }, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(JSON.parse(r.stdout.trim()).status, 'IDLE')
})

test('enabled asset: entrypoint still fails closed (exit 1) without quote settings or env', () => {
  const dir = mkdtempSync(join(tmpdir(), 'enabled-'))
  const f = join(dir, 'assets.json')
  writeFileSync(f, JSON.stringify({ quote: NULL_QUOTE, assets: [{ enabled: true, tokenKey: 'k' }] }))
  const idx = fileURLToPath(new URL('../src/index.js', import.meta.url))
  const r = spawnSync(process.execPath, [idx], { env: { PATH: process.env.PATH, ASSETS_FILE: f }, encoding: 'utf8' })
  assert.equal(r.status, 1)
  assert.match(r.stdout, /UNHEALTHY/); assert.match(r.stdout, /quote: set minLiquidity/)
})

test('shipped assets.json enables nothing and loads as IDLE, never as a running config', async () => {
  const { readFileSync } = await import('node:fs')
  const f = JSON.parse(readFileSync(new URL('../assets.json', import.meta.url), 'utf8'))
  assert.ok(f.assets.length >= 1); assert.equal(f.assets.every(a => a.enabled === false), true)
  // the on-chain TWAP template ships disabled and with no thresholds or market filled in: every value is a human decision
  const tw = f.assets.find(a => a.source === 'onchain-twap')
  assert.ok(tw && tw.enabled === false && tw.marketId === null && tw.pool.minPoolLiquidity === null && tw.pool.minHarmonicMeanLiquidity === null && tw.pool.maxSpotDivergenceTicks === null && tw.pool.policy.evidence === null)
  assert.equal(f.quote.minLiquidity, null) // still unpopulated
  assert.deepEqual(loadConfig({ CHAIN_ID: 'onyx-1', RPC_URL: 'u', REALM: 'r', REPORTER_ADDRESS: 'g1', ACCEPT_MAINNET_REFERENCE: 'true' }), IDLE)
})
test('enabling an asset requires liquidity attestation, onyx verification and distinct source/registry paths', () => {
  const pol = { meaning: 'm', evidence: 'https://e', verifiedBy: 'op', verifiedAt: '2026-12-06' }
  const ver = { tokenKey: 'k', decimals: 6, marketCollateralMatches: true, intendedAsset: 'GNS', checkedBy: 'op', checkedAt: '2026-12-06' }
  const good = { enabled: true, sourcePath: 'gno.land/r/x/gns', tokenKey: 'k', marketId: 1, decimals: 6, sourceDecimals: 6, minLiquidity: '1', liquidityPolicy: pol, onyxVerification: ver, minPrice: '1', maxPrice: '2', minChangeBps: 50 }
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
  // quote validation still applies as soon as one asset is enabled
  const loadQ = (quote, e = env) => loadConfig(e, () => JSON.stringify({ quote, assets: [good] }))
  assert.throws(() => loadQ(NULL_QUOTE), /quote: set minLiquidity/)
  assert.throws(() => loadQ({ sourcePath: 'q', minLiquidity: '1', liquidityPolicy: null }), /quote: liquidityPolicy/)
  assert.throws(() => loadQ({ minLiquidity: '1', liquidityPolicy: pol }), /quote: set sourcePath/)
  // env requirements still apply with an enabled asset
  for (const k of ['RPC_URL', 'REALM', 'REPORTER_ADDRESS', 'CHAIN_ID']) assert.throws(() => loadQ({ sourcePath: 'q', minLiquidity: '1', liquidityPolicy: pol }, { ...env, [k]: '' }), new RegExp(k))
  assert.throws(() => loadQ({ sourcePath: 'q', minLiquidity: '1', liquidityPolicy: pol }, { ...env, CHAIN_ID: 'mainnet' }), /Unsupported CHAIN_ID/)
  assert.throws(() => loadQ({ sourcePath: 'q', minLiquidity: '1', liquidityPolicy: pol }, { ...env, DRY_RUN: 'false' }), /REPORTER_MNEMONIC/)
  assert.throws(() => loadConfig(env, () => JSON.stringify({ quote: { sourcePath: 'q', minLiquidity: '1', liquidityPolicy: pol }, assets: [good, { ...good }] })), /Duplicate marketId/)
  assert.throws(() => load({ ...good, minPrice: null }), /set marketId, decimals/)
  assert.throws(() => load({ ...good, tokenKey: ' ', onyxVerification: { ...ver, tokenKey: ' ' } }), /tokenKey/)
  assert.throws(() => loadConfig({ ...env, ACCEPT_MAINNET_REFERENCE: 'false' }, () => JSON.stringify({ quote: { sourcePath: 'q', minLiquidity: '1', liquidityPolicy: pol }, assets: [good] })), /ACCEPT_MAINNET_REFERENCE/)
})
