import test from 'node:test'
import assert from 'node:assert/strict'
import { priceFromGnot, loadConfig } from '../src/config.js'
import { planPrice } from '../src/plan.js'

const ENV = { CHAIN_ID: 'onyx-1', RPC_URL: 'x', REALM: 'r', REPORTER_ADDRESS: 'g1x', GAS_WANTED: '1', GAS_FEE_UGNOT: '1' }
const file = JSON.stringify({ markets: [{ marketId: 1, priceGnot: '2' }] })

test('price scale: 2 GNOT per token = 2e12', () => {
  assert.equal(priceFromGnot('2'), 2_000_000_000_000n)
  assert.equal(priceFromGnot('0.052'), 52_000_000_000n)
})
test('rejects bad prices', () => {
  for (const s of ['0', '-1', '1e3', '', 'abc', 1, '0.1234567890123']) assert.throws(() => priceFromGnot(s))
})
test('config: dry run by default, mnemonic only needed live', () => {
  assert.equal(loadConfig(ENV, () => file).dryRun, true)
  assert.throws(() => loadConfig({ ...ENV, DRY_RUN: 'false' }, () => file), /REPORTER_MNEMONIC/)
  assert.equal(loadConfig({ ...ENV, DRY_RUN: 'false', REPORTER_MNEMONIC: 'm' }, () => file).dryRun, false)
})
test('config: PRICES_JSON overrides file; mainnet refused', () => {
  const c = loadConfig({ ...ENV, PRICES_JSON: JSON.stringify({ markets: [{ marketId: 3, priceGnot: '5' }] }) }, () => file)
  assert.equal(c.markets[0].marketId, 3)
  assert.throws(() => loadConfig({ ...ENV, CHAIN_ID: 'gnoland1' }, () => file), /Testnet only/)
})
test('config: the admin-controlled demo oracle refuses the real mainnet chain id gnoland-1 (dual-network support does not extend to it)', () => {
  assert.throws(() => loadConfig({ ...ENV, CHAIN_ID: 'gnoland-1', DRY_RUN: 'false', REPORTER_MNEMONIC: 'm' }, () => file), /Testnet only/)
})
const m = { target: 2_000_000_000_000n, mode: 'fixed', wobbleBps: 0 }
test('first price (no on-chain price) is published as-is', () => {
  assert.equal(planPrice({ market: m, onchain: { hasPrice: false, tripped: false, price: 0n, maxPriceJumpBps: 2000 } }).price, m.target)
})
test('big move is walked in steps under the jump limit', () => {
  const o = { hasPrice: true, tripped: false, price: 1_000_000_000_000n, maxPriceJumpBps: 2000 }
  const p = planPrice({ market: m, onchain: o })
  assert.equal(p.price, 1_180_000_000_000n) // +18% (2000 - 200 margin)
  assert.equal(p.clamped, true)
  const down = planPrice({ market: { ...m, target: 100n }, onchain: o })
  assert.equal(down.price, 820_000_000_000n)
})
test('small move is not clamped; tripped market gets the target', () => {
  const o = { hasPrice: true, tripped: false, price: 1_950_000_000_000n, maxPriceJumpBps: 2000 }
  assert.equal(planPrice({ market: m, onchain: o }).clamped, false)
  assert.equal(planPrice({ market: m, onchain: { ...o, tripped: true, price: 1n } }).price, m.target)
})
test('wobble stays within bounds', () => {
  const w = { ...m, mode: 'wobble', wobbleBps: 50 }
  for (const r of [0, 0.5, 0.999999]) {
    const p = planPrice({ market: w, onchain: { hasPrice: false, price: 0n, tripped: false, maxPriceJumpBps: 2000 }, rand: () => r }).price
    assert.ok(p >= 1_990_000_000_000n && p <= 2_010_000_000_000n, String(p))
  }
})

test('config: gnoland-1 is accepted only with the explicit ALLOW_MAINNET_ORACLE=true opt-in', () => {
  const e = { ...ENV, CHAIN_ID: 'gnoland-1' }
  assert.throws(() => loadConfig(e, () => file), /Testnet only/)
  assert.equal(loadConfig({ ...e, ALLOW_MAINNET_ORACLE: 'true' }, () => file).chainId, 'gnoland-1')
})

test('config: live signing on gnoland-1 needs the exact MAINNET_SIGNING_AUTHORIZATION phrase', () => {
  const e = { ...ENV, CHAIN_ID: 'gnoland-1', ALLOW_MAINNET_ORACLE: 'true', DRY_RUN: 'false', REPORTER_MNEMONIC: 'x' }
  assert.throws(() => loadConfig(e, () => file), /MAINNET_SIGNING_AUTHORIZATION=authorize-mainnet-signing:gnoland-1:/)
  const phrase = `authorize-mainnet-signing:gnoland-1:${e.REPORTER_ADDRESS}:${e.REALM}`
  assert.equal(loadConfig({ ...e, MAINNET_SIGNING_AUTHORIZATION: phrase }, () => file).mainnetSigningAuthorized, true)
})
