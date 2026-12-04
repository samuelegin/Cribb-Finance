// Parses the REAL view output captured from the Gno test VM (tests/fixtures, regenerate with
// contracts/tools/gen_view_fixtures.py). Wrapped in the documented qeval envelope.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { ABI } from '../src/lib/abi.js'
import { exprFor } from '../src/lib/cribb.js'
import { parseQevalString, parseQevalInt, fmtArg } from '../src/lib/qeval.js'
import { toUi, symbolOf } from '../src/lib/views.js'

const fx = n => fs.readFileSync(new URL(`./fixtures/${n}.txt`, import.meta.url), 'utf8')
const env = n => `(${JSON.stringify(fx(n))} string)`

test('MarketJSON fixture -> normalized market', () => {
  const m = ABI.market.parse(env('market'))
  assert.equal(m.id, 1); assert.equal(m.path, 'gno.land/r/test/cribbtok.CTK'); assert.equal(m.paused, false)
  assert.equal(m.cfg.ltvBps, 7000n); assert.equal(m.cfg.liquidationThresholdBps, 8000n); assert.equal(m.cfg.collateralDecimals, 6n)
  assert.equal(m.totalSupplyAssets, 1000000007n); assert.equal(m.totalBorrowAssets, 140000007n); assert.equal(m.totalCollateral, 100000000n)
  assert.equal(m.oracle.price, 2000000000000n); assert.equal(m.oracle.usable, true); assert.equal(m.oracle.freshReporters, 3n)
  assert.equal(m.oracle.unusableReason, null); assert.equal(m.accrued, true)
  const ui = toUi(m)
  assert.equal(ui.ltv, 0.7); assert.equal(ui.liq, 0.8); assert.equal(ui.bonus, 0.05); assert.equal(ui.kink, 0.8); assert.equal(ui.dec, 6); assert.equal(ui.sym, 'CTK')
})
test('MarketJSON with asOfHeight 0: usability unknown (null), not guessed', () => {
  const m = ABI.market.parse(env('market_noheight'))
  assert.equal(m.oracle.usable, null); assert.equal(m.oracle.freshReporters, null); assert.equal(m.accrued, false)
})
test('PositionJSON fixtures', () => {
  const p = ABI.position.parse(env('position'))
  assert.equal(p.collateral, 100000000n); assert.equal(p.debtAssets, 140000007n); assert.equal(p.healthFactorWad, 1142857085714288571n)
  assert.equal(p.liquidatable, false); assert.equal(p.priceUsable, true); assert.equal(p.liquidationMaxRepay, null)
  const e = ABI.position.parse(env('position_empty'))
  assert.equal(e.collateral, 0n); assert.equal(e.debtAssets, 0n); assert.equal(e.supplyAssets, 0n)
})
test('OracleJSON fixture', () => {
  const o = ABI.oracle.parse(env('oracle'))
  assert.equal(o.reporters.length, 3); assert.ok(o.reporters.every(r => r.fresh === true && r.price === 2000000000000n))
})
test('scalar views', () => {
  assert.equal(ABI.realmAddress.parse(`(${JSON.stringify(fx('realm_address'))} string)`), fx('realm_address'))
  assert.match(fx('realm_address'), /^g1[0-9a-z]{38}$/)
  assert.equal(ABI.previewSupply.parse(`(${fx('preview_supply')} uint64)`), BigInt(fx('preview_supply')))
  assert.equal(ABI.marketCount.parse(`(${fx('market_count')} uint64)`), 1n)
})
test('parsers are strict: a changed view shape throws instead of defaulting', () => {
  const j = JSON.parse(fx('market'))
  delete j.cash
  assert.throws(() => ABI.market.parse(`(${JSON.stringify(JSON.stringify(j))} string)`), /View format changed: cash/)
  const k = JSON.parse(fx('market')); k.totalSupplyAssets = 5
  assert.throws(() => ABI.market.parse(`(${JSON.stringify(JSON.stringify(k))} string)`), /View format changed: totalSupplyAssets/)
  const o = JSON.parse(fx('oracle')); o.reporters = {}
  assert.throws(() => ABI.oracle.parse(`(${JSON.stringify(JSON.stringify(o))} string)`), /reporters/)
  assert.throws(() => parseQevalString('garbage'), /Unexpected qeval/); assert.throws(() => parseQevalInt('garbage'), /Unexpected qeval/)
})
test('qeval expressions: uint64 as numeric literal, address as quoted literal', () => {
  const user = 'g154a6qte3v876lhte9chuzs7ekn4cu6zd3gdn36'
  assert.equal(exprFor(ABI.market, { marketId: 1, asOf: 133n }), 'MarketJSON(1,133)')
  assert.equal(exprFor(ABI.position, { marketId: 2, user, asOf: 9n }), `PositionJSON(2,"${user}",9)`)
  assert.equal(exprFor(ABI.marketCount, {}), 'MarketCount()')
  assert.equal(exprFor(ABI.markets, {}), 'Render("")')
  assert.throws(() => fmtArg('u64', -1), /Invalid uint64/); assert.throws(() => fmtArg('u64', '01'), /Invalid uint64/)
  assert.throws(() => fmtArg('u64', 2n ** 64n), /Invalid uint64/); assert.throws(() => fmtArg('u64', '1; evil()'), /Invalid uint64/)
  assert.throws(() => fmtArg('addr', 'g1"+evil()+"'), /Invalid address/); assert.throws(() => fmtArg('addr', 'cosmos1abc'), /Invalid address/)
})
test('CreateMarketSimple argument order', () => {
  const a = ABI.createMarket.args({ path: 'gno.land/r/x.Y', ltvBps: 7000, liqBps: 8000, bonusBps: 500, baseBps: 200, slopeLowBps: 800, slopeHighBps: 30000, kinkBps: 8000, reserveFactorBps: 1000, dec: 6, maxPriceAgeBlocks: 1000, maxPriceJumpBps: 2000, minDebtUgnot: 1000n, quorum: 2 })
  assert.deepEqual(a, ['gno.land/r/x.Y', '7000', '8000', '500', '200', '800', '30000', '8000', '1000', '6', '1000', '2000', '1000', '2'])
})
test('symbolOf', () => { assert.equal(symbolOf('gno.land/r/demo/defi/foo20.FOO'), 'FOO'); assert.equal(symbolOf('gno.land/r/x/y'), 'Y') })
