import test from 'node:test'
import assert from 'node:assert/strict'
import { parseUsdPrices, apiPathOf, collateralUsd, gnotUsd, uiDec, usdValue, fmtUsd, WUGNOT_KEY } from '../src/lib/usd.js'
const body = { message: 'Success', data: [{ path: 'gno.land/r/gnoswap/gns.GNS', usd: '0.0107' }, { path: 'gno.land/r/gnoland/wugnot.wugnot', usd: 0.044 }, { path: 'x', usd: 'bad' }, { nope: 1 }] }
test('parse: keeps valid usd entries only', () => { const m = parseUsdPrices(body); assert.equal(m.size, 2); assert.equal(m.get('gno.land/r/gnoswap/gns.GNS'), 0.0107) })
test('parse: rejects failures', () => { assert.equal(parseUsdPrices({ message: 'Error', data: [] }), null); assert.equal(parseUsdPrices(null), null) })
test('apiPathOf strips the grc20reg symbol', () => { assert.equal(apiPathOf('gno.land/r/gnoswap/gns.GNS'), 'gno.land/r/gnoswap/gns'); assert.equal(apiPathOf(WUGNOT_KEY), 'gno.land/r/gnoland/wugnot'); assert.equal(apiPathOf(''), null) })
test('lookups', () => { const p = parseUsdPrices(body); assert.equal(collateralUsd(p, { path: 'gno.land/r/gnoswap/gns.GNS' }), 0.0107); assert.equal(gnotUsd(p), 0.044); assert.equal(collateralUsd(p, { path: 'a.B' }), null); assert.equal(gnotUsd(null), null) })
test('uiDec only rescales wugnot with 0 decimals', () => { assert.equal(uiDec({ dec: 0, path: WUGNOT_KEY }), 6); assert.equal(uiDec({ dec: 6, path: 'gno.land/r/gnoswap/gns.GNS' }), 6); assert.equal(uiDec({ dec: 0, path: 'other.X' }), 0); assert.equal(uiDec({ path: WUGNOT_KEY }), null) })
test('usdValue + fmtUsd', () => { assert.equal(usdValue(5000002n, 6, 0.044), 5.000002 * 0.044); assert.equal(usdValue(1n, 6, null), null); assert.equal(fmtUsd(1234.5), '$1,234.50'); assert.equal(fmtUsd(0.0107), '$0.0107'); assert.equal(fmtUsd(0.00798), '$0.00798'); assert.equal(fmtUsd(null), null) })
