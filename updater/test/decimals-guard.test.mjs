import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluate } from '../src/evaluate.js'
import { loadConfig } from '../src/config.js'
import { cribbPrice, parseDecimal } from '../src/price.js'

// Regression for the unit hazard found in the Phase 2 audit. The realm values collateral as
// amount * price / (10^collateralDecimals * 1e6); the updater's price is "per whole token" of the SOURCE.
// They only agree when the source's decimals equal the on-chain decimals.
// Market 1 on Onyx: wugnot, collateralDecimals 0 (1 unit = 1 ugnot), stored price 1000000.

const ME = 'g1reporter'
const wugnotMarket = { id: 1n, path: 'gno.land/r/gnoland/wugnot.wugnot', cfg: { collateralDecimals: 0n, maxPriceAgeBlocks: 1000n, maxPriceJumpBps: 2000n }, oracle: { minQuorum: 1n, tripped: false, hasPrice: true, price: 1000000n, priceHeight: 1n } }
const oracle = { reporters: [{ reporter: ME, price: 1000000n, height: 1n }] }
const cfg = { maxMarketPriceAgeBlocks: 1000n, maxMarketJumpBps: 2000n, requireSoleReporter: true, freshnessMode: 'strict', maxSeriesAgeSec: 15300, runIntervalBlocks: 100n }
const run = asset => evaluate({ asset, quote: {}, prices: new Map(), market: wugnotMarket, oracle, height: 50n, reporter: ME, cfg, now: Date.now() })

test('the formula really is wrong by 10^6 for a 0-decimal token (why the guard exists)', () => {
  const naive = cribbPrice(parseDecimal('1.0'), parseDecimal('1.0')) // equal USD prices, as for wugnot vs GNOT
  assert.equal(naive, 1_000_000_000_000n)
  assert.equal(naive / 1_000_000n, 1_000_000n) // the stored, correct price is 1000000
})

test('a source whose unit differs from the on-chain decimals is refused before any price is used', () => {
  const asset = { marketId: 1n, tokenKey: wugnotMarket.path, decimals: 0, sourceDecimals: 6 }
  assert.throws(() => run(asset), e => e.code === 'SOURCE_DECIMALS_MISMATCH')
  assert.throws(() => run({ ...asset, sourceDecimals: undefined }), e => e.code === 'SOURCE_DECIMALS_MISMATCH', 'missing is refused too')
})

test('matching units pass the guard (the run then proceeds to the normal price checks)', () => {
  const asset = { marketId: 1n, tokenKey: wugnotMarket.path, decimals: 0, sourceDecimals: 0 }
  assert.throws(() => run(asset), e => e.code === 'NO_ORACLE_PRICE', 'passed the guard; stops later only because no prices were supplied')
})

test('config refuses to enable an asset without a matching sourceDecimals', () => {
  const pol = { meaning: 'm', evidence: 'e', verifiedBy: 'op', verifiedAt: '2026-12-10' }
  const ver = { tokenKey: 'k', decimals: 6, marketCollateralMatches: true, intendedAsset: 'GNS', checkedBy: 'op', checkedAt: '2026-12-10' }
  const good = { enabled: true, sourcePath: 'p', tokenKey: 'k', marketId: 1, decimals: 6, sourceDecimals: 6, minLiquidity: '1', liquidityPolicy: pol, onyxVerification: ver, minPrice: '1', maxPrice: '2', minChangeBps: 50 }
  const env = { CHAIN_ID: 'onyx-1', RPC_URL: 'u', REALM: 'r', REPORTER_ADDRESS: 'g1', ACCEPT_MAINNET_REFERENCE: 'true' }
  const load = a => loadConfig(env, () => JSON.stringify({ quote: { sourcePath: 'q', minLiquidity: '1', liquidityPolicy: pol }, assets: [a] }))
  assert.equal(load(good).assets.length, 1)
  assert.throws(() => load({ ...good, sourceDecimals: undefined }), /sourceDecimals/)
  assert.throws(() => load({ ...good, sourceDecimals: null }), /sourceDecimals/)
  assert.throws(() => load({ ...good, sourceDecimals: 18 }), /sourceDecimals/)
})
