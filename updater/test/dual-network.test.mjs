// Dual-network updater: chain-aware config (onyx-1 / gnoland-1 / dev), separate verification, explicit mainnet signing
// authorization, RPC chain checks, disabled-by-default. Pure config tests plus run() against stubs; no network, no signing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadConfig, IDLE_REASON } from '../src/config.js'
import { assertMayBroadcast, mainnetAuthorizationPhrase } from '../src/authorize.js'
import { WUGNOT_KEY, POOL_REALM, evaluateTwap } from '../src/twap.js'
import { run } from '../src/run.js'

const REALM = 'gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb'
const TOK = 'gno.land/r/example/tok.TOK', REP = 'g1mainnetreporter'
const policy = { meaning: 'm', evidence: 'https://e', verifiedBy: 'op', verifiedAt: '2026-12-13' }
const pool = { path: `${WUGNOT_KEY}:${TOK}:3000`, lookbackSec: 1800, maxNewestAgeSec: 900, minPoolLiquidity: '1000', minHarmonicMeanLiquidity: '2000', maxSpotDivergenceTicks: 50, policy }
const mver = { chainId: 'gnoland-1', realm: REALM, poolRealm: POOL_REALM, reporter: REP, tokenKey: TOK, decimals: 6, marketId: 1, marketCollateralMatches: true, intendedAsset: 'TOK', checkedBy: 'op', checkedAt: '2026-12-13' }
const masset = (o = {}) => ({ enabled: true, network: 'gnoland-1', source: 'onchain-twap', tokenKey: TOK, marketId: 1, decimals: 6, minChangeBps: 50, minPrice: '1', maxPrice: '99999999999999', pool, mainnetVerification: mver, ...o })
const mfile = (assets = [masset()], o = {}) => JSON.stringify({ network: 'gnoland-1', realm: REALM, assets, ...o })
const MENV = { CHAIN_ID: 'gnoland-1', RPC_URL: 'https://rpc.gno.land', REALM, MAINNET_REPORTER_ADDRESS: REP }
const load = (env, file) => loadConfig(env, () => file)

// Onyx fixtures (unchanged shape: no `network`, onyxVerification)
const oasset = { enabled: true, source: 'onchain-twap', tokenKey: TOK, marketId: 1, decimals: 6, minChangeBps: 50, minPrice: '1', maxPrice: '99999999999999', pool,
  onyxVerification: { tokenKey: TOK, decimals: 6, marketCollateralMatches: true, intendedAsset: 'TOK', checkedBy: 'op', checkedAt: '2026-12-13' } }
const OENV = { CHAIN_ID: 'onyx-1', RPC_URL: 'u', REALM, REPORTER_ADDRESS: 'g1onyxreporter' }

test('mainnet config loads in dry-run by default: no mnemonic, no signing, network-specific reporter', () => {
  const c = load(MENV, mfile())
  assert.equal(c.chainId, 'gnoland-1'); assert.equal(c.mainnet, true)
  assert.equal(c.dryRun, true); assert.equal(c.mnemonic, null); assert.equal(c.mainnetSigningAuthorized, false)
  assert.equal(c.reporter, REP); assert.equal(c.realm, REALM)
})
test('DRY_RUN is on unless it is exactly "false"', () => {
  for (const v of [undefined, '', 'FALSE', 'False', '0', 'no', 'true', ' false']) assert.equal(load({ ...MENV, ...(v === undefined ? {} : { DRY_RUN: v }) }, mfile()).dryRun, true, String(v))
  assert.equal(load({ ...OENV }, JSON.stringify({ assets: [oasset] })).dryRun, true)
})
test('Onyx regression: an unlabelled Onyx file with onyxVerification loads exactly as before', () => {
  const c = load(OENV, JSON.stringify({ assets: [oasset] }))
  assert.equal(c.chainId, 'onyx-1'); assert.equal(c.mainnet, false); assert.equal(c.reporter, 'g1onyxreporter'); assert.equal(c.assets.length, 1)
  assert.equal(load({ ...OENV, CHAIN_ID: 'dev' }, JSON.stringify({ assets: [oasset] })).chainId, 'dev')
  assert.equal(load({ ...OENV, DRY_RUN: 'false', REPORTER_MNEMONIC: 'x y z' }, JSON.stringify({ assets: [oasset] })).mnemonic, 'x y z') // Onyx needs no extra authorization
})
test('unknown chain ids are rejected', () => {
  for (const id of ['gnoland-2', 'mainnet', 'test12', 'ONYX-1', '']) assert.throws(() => load({ ...OENV, CHAIN_ID: id }, JSON.stringify({ assets: [oasset] })), /Missing env CHAIN_ID|Unsupported CHAIN_ID/, id)
})

test('mainnet transactions need an explicit, reporter- and realm-specific authorization on top of DRY_RUN=false', () => {
  const live = { ...MENV, DRY_RUN: 'false', MAINNET_REPORTER_MNEMONIC: 'a b c' }
  assert.throws(() => load(live, mfile()), /not authorized/)
  assert.throws(() => load({ ...live, MAINNET_SIGNING_AUTHORIZATION: 'true' }, mfile()), /not authorized/)
  assert.throws(() => load({ ...live, MAINNET_SIGNING_AUTHORIZATION: mainnetAuthorizationPhrase('g1someoneelse', REALM) }, mfile()), /not authorized/)
  assert.throws(() => load({ ...live, MAINNET_SIGNING_AUTHORIZATION: mainnetAuthorizationPhrase(REP, 'gno.land/r/other/cribb') }, mfile()), /not authorized/)
  const c = load({ ...live, MAINNET_SIGNING_AUTHORIZATION: mainnetAuthorizationPhrase(REP, REALM) }, mfile())
  assert.equal(c.mainnetSigningAuthorized, true); assert.equal(c.dryRun, false); assert.equal(c.mnemonic, 'a b c')
})
test('ACCEPT_MAINNET_REFERENCE is not a mainnet authorization', () => {
  const live = { ...MENV, DRY_RUN: 'false', MAINNET_REPORTER_MNEMONIC: 'a b c', ACCEPT_MAINNET_REFERENCE: 'true' }
  assert.throws(() => load(live, mfile()), /not authorized/)
  // and the authorization phrase does not stand in for ACCEPT_MAINNET_REFERENCE on Onyx API assets
  const api = { enabled: true, sourcePath: 'p', tokenKey: TOK, marketId: 1, decimals: 6, sourceDecimals: 6, minLiquidity: '1', liquidityPolicy: policy, minPrice: '1', maxPrice: '2', minChangeBps: 50, onyxVerification: oasset.onyxVerification }
  assert.throws(() => load({ ...OENV, MAINNET_SIGNING_AUTHORIZATION: mainnetAuthorizationPhrase('g1onyxreporter', REALM) }, JSON.stringify({ quote: { sourcePath: 'q', minLiquidity: '1', liquidityPolicy: policy }, assets: [api] })), /ACCEPT_MAINNET_REFERENCE/)
})
test('signer and reporter settings are network-specific', () => {
  const live = { ...MENV, DRY_RUN: 'false', MAINNET_SIGNING_AUTHORIZATION: mainnetAuthorizationPhrase(REP, REALM) }
  assert.throws(() => load({ ...live, REPORTER_MNEMONIC: 'onyx key' }, mfile()), /Missing env MAINNET_REPORTER_MNEMONIC/)   // an Onyx key is never used for mainnet
  const { MAINNET_REPORTER_ADDRESS, ...noRep } = MENV
  assert.throws(() => load({ ...noRep, REPORTER_ADDRESS: 'g1onyxreporter' }, mfile()), /Missing env MAINNET_REPORTER_ADDRESS/)
  // and the other way: mainnet variables are ignored on Onyx
  const c = load({ ...OENV, MAINNET_REPORTER_ADDRESS: REP, MAINNET_REPORTER_MNEMONIC: 'm', DRY_RUN: 'false', REPORTER_MNEMONIC: 'onyx' }, JSON.stringify({ assets: [oasset] }))
  assert.deepEqual([c.reporter, c.mnemonic], ['g1onyxreporter', 'onyx'])
})

test('Onyx verification is never accepted as a mainnet fact (and vice versa)', () => {
  const { mainnetVerification, ...bare } = masset()
  assert.throws(() => load(MENV, mfile([{ ...bare, onyxVerification: oasset.onyxVerification }])), /onyxVerification is an Onyx record/)
  assert.throws(() => load(MENV, mfile([{ ...masset(), onyxVerification: oasset.onyxVerification }])), /onyxVerification is an Onyx record/)
  assert.throws(() => load(MENV, mfile([bare])), /mainnetVerification/)
  assert.throws(() => load(OENV, JSON.stringify({ assets: [{ ...oasset, mainnetVerification: mver }] })), /gnoland-1 asset/)
  assert.throws(() => load(OENV, JSON.stringify({ assets: [{ ...oasset, network: 'gnoland-1' }] })), /gnoland-1 asset/)
})
test('mainnet verification must match this asset, chain, realm, pool realm and reporter exactly', () => {
  const bad = o => mfile([masset({ mainnetVerification: { ...mver, ...o } })])
  for (const o of [{ chainId: 'onyx-1' }, { tokenKey: 'gno.land/r/other/x.X' }, { decimals: 0 }, { marketId: 2 }, { marketCollateralMatches: false }, { marketCollateralMatches: 'true' },
    { realm: 'gno.land/r/other/cribb' }, { poolRealm: 'gno.land/r/gnoswap/v9/pool' }, { reporter: 'g1other' }, { checkedBy: '' }, { checkedAt: null }, { intendedAsset: undefined }]) {
    assert.throws(() => load(MENV, bad(o)), /mainnetVerification|verified realm|poolRealm|reporter/, JSON.stringify(o))
  }
  assert.throws(() => load({ ...MENV, REALM: 'gno.land/r/other/cribb' }, mfile()), /must equal REALM/)
  assert.throws(() => load(MENV, mfile([masset()], { realm: 'gno.land/r/other/cribb' })), /must equal REALM/)
})
test('the GnoSwap API source is not accepted on gnoland-1', () => {
  const api = masset({ source: 'gnoswap-api', sourcePath: 'p', sourceDecimals: 6, minLiquidity: '1', liquidityPolicy: policy })
  assert.throws(() => load({ ...MENV, ACCEPT_MAINNET_REFERENCE: 'true' }, mfile([api], { quote: { sourcePath: 'q', minLiquidity: '1', liquidityPolicy: policy } })), /must use source onchain-twap/)
  assert.throws(() => load(MENV, mfile([{ ...masset(), source: undefined }])), /must use source onchain-twap/) // a missing source defaults to the API: also refused
})
test('asset files are bound to their network', () => {
  assert.throws(() => load(MENV, JSON.stringify({ realm: REALM, assets: [masset()] })), /assets file is for network/)                     // unlabelled file on mainnet
  assert.throws(() => load(MENV, JSON.stringify({ network: 'onyx-1', realm: REALM, assets: [masset()] })), /assets file is for network/)  // Onyx file on mainnet
  assert.throws(() => load(OENV, JSON.stringify({ network: 'gnoland-1', assets: [oasset] })), /assets file is for network/)               // mainnet file on Onyx
  assert.throws(() => load({ ...OENV, CHAIN_ID: 'dev' }, JSON.stringify({ network: 'gnoland-1', assets: [oasset] })), /assets file is for network/)
  assert.throws(() => load(MENV, mfile([masset({ network: 'onyx-1' })])), /asset.network must be gnoland-1/)
})
test('assets stay disabled: nothing is enabled implicitly, and enabled must be a real boolean', () => {
  for (const env of [MENV, { CHAIN_ID: 'gnoland-1' }]) {
    const c = load(env, mfile([masset({ enabled: false }), masset({ enabled: false, marketId: 2 })]))
    assert.equal(c.idle, true); assert.equal(c.reason, IDLE_REASON); assert.deepEqual(c.assets, [])
  }
  assert.throws(() => load(MENV, mfile([masset({ enabled: 'true' })])), /enabled must be true or false/)
  assert.throws(() => load(MENV, mfile([masset({ enabled: undefined })])), /enabled must be true or false/)
})
test('shipped files: both networks idle out of the box, and each is bound to its own network', () => {
  for (const [chain, f] of [['gnoland-1', 'assets.mainnet.json'], ['onyx-1', 'assets.json']]) {
    const file = JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'))
    assert.ok(file.assets.every(a => a.enabled === false), `${f}: every asset disabled`)
    assert.equal(loadConfig({ CHAIN_ID: chain }).idle, true, chain)
  }
  const m = JSON.parse(readFileSync(new URL('../assets.mainnet.json', import.meta.url), 'utf8'))
  assert.equal(m.network, 'gnoland-1')
  assert.ok(!JSON.stringify(m).match(/onyx|gnoswap\/gns|wugnot/i) || /Onyx/.test(m._readme), 'no Onyx token keys or candidates are carried into the mainnet file')
  assert.ok(!('onyxVerification' in m.assets[0]))
})

test('shipped files: every pool threshold, including the harmonic mean liquidity floor, is unset (a human decision), in both networks', () => {
  for (const f of ['assets.json', 'assets.mainnet.json']) {
    const file = JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'))
    const pools = file.assets.filter(a => a.pool).map(a => a.pool)
    assert.ok(pools.length >= 1, `${f}: has a pool template`)
    for (const p of pools) {
      assert.ok('minHarmonicMeanLiquidity' in p, `${f}: minHarmonicMeanLiquidity present`)
      assert.deepEqual([p.minPoolLiquidity, p.minHarmonicMeanLiquidity, p.maxSpotDivergenceTicks, p.maxNewestAgeSec], [null, null, null, null], f)
    }
    assert.ok(file.assets.every(a => a.enabled === false), `${f}: disabled`)
  }
})
test('harmonic mean floor is required identically on Onyx and mainnet, and the two floors are separate settings', () => {
  const noHml = { ...pool, minHarmonicMeanLiquidity: undefined }
  assert.throws(() => load(MENV, mfile([masset({ pool: noHml })])), /minHarmonicMeanLiquidity/)
  assert.throws(() => load(OENV, JSON.stringify({ assets: [{ ...oasset, pool: noHml }] })), /minHarmonicMeanLiquidity/)
  assert.throws(() => load(MENV, mfile([masset({ pool: { ...pool, minHarmonicMeanLiquidity: '0' } })])), /minHarmonicMeanLiquidity/)
  // a floor for current liquidity does not stand in for the historical one
  assert.throws(() => load(MENV, mfile([masset({ pool: { ...pool, minHarmonicMeanLiquidity: null, minPoolLiquidity: '1000' } })])), /minHarmonicMeanLiquidity/)
  assert.equal(load(MENV, mfile()).assets[0].pool.minHarmonicMeanLiquidity, '2000')
  assert.equal(load(OENV, JSON.stringify({ assets: [oasset] })).assets[0].pool.minHarmonicMeanLiquidity, '2000')
})
test('mainnet dry-run rejects a thin historical pool end to end and still never submits', async () => {
  const w = wire('gnoland-1'); w.chain.poolSnapshot = async () => ({ ...snap(), harmonicMeanLiquidity: 1n })
  const { sum, logs } = await go({ ...base, chainId: 'gnoland-1', dryRun: false, mainnetSigningAuthorized: true }, w)
  assert.deepEqual([sum.errors, w.calls.submit, logs[0].reason], [1, 0, 'INSUFFICIENT_HARMONIC_MEAN_LIQUIDITY'])
})

test('assertMayBroadcast: dry-run, unknown chain and unauthorized mainnet all refuse; testnets keep the old rule', () => {
  assert.throws(() => assertMayBroadcast({ chainId: 'onyx-1', dryRun: true }), /DRY_RUN/)
  assert.throws(() => assertMayBroadcast({ chainId: 'onyx-1' }), /DRY_RUN/)
  assert.throws(() => assertMayBroadcast({ chainId: 'gnoland-2', dryRun: false }), /unsupported chain/)
  assert.throws(() => assertMayBroadcast({ chainId: 'gnoland-1', dryRun: false }), /not explicitly authorized/)
  assert.throws(() => assertMayBroadcast({ chainId: 'gnoland-1', dryRun: false, mainnetSigningAuthorized: 'true' }), /not explicitly authorized/)
  assert.doesNotThrow(() => assertMayBroadcast({ chainId: 'onyx-1', dryRun: false }))
  assert.doesNotThrow(() => assertMayBroadcast({ chainId: 'dev', dryRun: false }))
  assert.doesNotThrow(() => assertMayBroadcast({ chainId: 'gnoland-1', dryRun: false, mainnetSigningAuthorized: true }))
})

// ---- run(): RPC chain id and the last gate before a transaction ----
const NOW = 1796894082
const obs = (index, timestamp, c = 0n, initialized = true) => ({ index, timestamp, tickCumulative: c, initialized })
const unused = from => Array.from({ length: 100 - from }, (_, i) => obs(from + i, 1, 0n, false))
const snap = () => ({ nowSec: NOW, spotTick: 13826, index: 2, cardinality: 100, observations: [obs(0, 1796880000), obs(1, 1796889369), obs(2, 1796893774), ...unused(3)], cumulatives: [54974148580n, 54999035380n], consultTick: 13826, liquidity: 5000000n, harmonicMeanLiquidity: 4000000n })
const rasset = { marketId: 1, tokenKey: TOK, source: 'onchain-twap', decimals: 6, minPrice: '100000000000', maxPrice: '900000000000', minChangeBps: 50, pool: { path: `${WUGNOT_KEY}:${TOK}:3000`, lookbackSec: 1800, maxNewestAgeSec: 900, minPoolLiquidity: '1000', minHarmonicMeanLiquidity: '2000', maxSpotDivergenceTicks: 50 } }
const base = { assets: [rasset], reporter: 'g1reporter', maxSeriesAgeSec: 15300, maxBlockAgeSec: 120, runIntervalBlocks: 100n, maxMarketPriceAgeBlocks: 720n, maxMarketJumpBps: 2000n, requireSoleReporter: true }
const market = () => ({ id: 1, path: TOK, cfg: { collateralDecimals: 6n, maxPriceAgeBlocks: 600n, maxPriceJumpBps: 1000n }, oracle: { hasPrice: false, price: null, priceHeight: null, tripped: false, minQuorum: 1n } })
const oracle = () => ({ reporters: [{ reporter: 'g1reporter', price: null, height: null, fresh: null }] })
const wire = (chainId, rpcChain) => {
  const calls = { submit: 0, market: 0 }
  return { calls,
    chain: { status: async () => ({ chainId: rpcChain ?? chainId, height: 1000n, blockTime: NOW * 1000 }), market: async () => { calls.market++; return market() }, oracle: async () => oracle(), poolSnapshot: async () => snap() },
    signer: { submitPrice: async () => { calls.submit++; throw new Error('stub signer: no real transaction') } },
    http: { fetchFn: async () => { throw new Error('API must not be contacted') }, retries: 0 } }
}
const go = (cfg, w) => { const logs = []; return run({ cfg, chain: w.chain, signer: w.signer, http: w.http, log: l => logs.push(l), now: () => NOW * 1000 }).then(sum => ({ sum, logs })) }

test('RPC reporting a different chain than configured aborts before any read of market state or any signing', async () => {
  for (const [cfgChain, rpcChain] of [['gnoland-1', 'onyx-1'], ['onyx-1', 'gnoland-1'], ['gnoland-1', 'gnoland-2']]) {
    const w = wire(cfgChain, rpcChain)
    await assert.rejects(go({ ...base, chainId: cfgChain, dryRun: false, mainnetSigningAuthorized: true }, w), e => e.code === 'WRONG_CHAIN')
    assert.deepEqual([w.calls.market, w.calls.submit], [0, 0])
  }
})
test('mainnet dry-run evaluates the TWAP but never submits', async () => {
  const w = wire('gnoland-1')
  const { sum, logs } = await go({ ...base, chainId: 'gnoland-1', dryRun: true, mainnetSigningAuthorized: false }, w)
  assert.deepEqual([sum.accepted, sum.submitted, sum.errors, w.calls.submit], [1, 0, 0, 0]); assert.equal(logs[0].status, 'DRY_RUN')
})
test('mainnet with DRY_RUN off but no authorization: the submit gate refuses and the signer is never called', async () => {
  const w = wire('gnoland-1')
  const { sum, logs } = await go({ ...base, chainId: 'gnoland-1', dryRun: false, mainnetSigningAuthorized: false }, w)
  assert.equal(w.calls.submit, 0); assert.equal(sum.errors, 1); assert.equal(sum.submitted, 0)
  assert.match(logs[0].detail, /not explicitly authorized/)
  // control: the same setup on a testnet chain does reach the signer, so the gate above is what stopped mainnet
  const c = wire('dev')
  await go({ ...base, chainId: 'dev', dryRun: false }, c)
  assert.equal(c.calls.submit, 1)
})
