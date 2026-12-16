import test from 'node:test'
import assert from 'node:assert/strict'
import { parseRender } from '../src/lib/render.js'
import { parseQevalString } from '../src/lib/rpc.js'
import { explain, extractContractError } from '../src/lib/errors.js'
import { ABI, MAX_U64 } from '../src/lib/abi.js'

// Mirrors r/…/cribb/render.gno string concatenation exactly.
const mk = (id, path, sup, bor, res, cash, bad, paused, trip, price) =>
  `## Market ${id}\n- collateral token: ${path}\n- supply assets: ${sup}\n- borrow assets: ${bor}\n- reserves: ${res}\n- cash: ${cash}\n- bad debt written off: ${bad}\n- paused: ${paused}  oracle tripped: ${trip}  has price: ${price}\n\n`
const head = (n, c) => `# Cribb Finance (Milestone 02, unaudited, not production ready)\n\nMarkets: ${n}  |  Total accounted cash (ugnot): ${c}\n\n`

test('parseRender: empty realm', () => {
  const r = parseRender(head(0, 0)); assert.deepEqual(r.markets, []); assert.equal(r.totalCash, 0n)
})
test('parseRender: two markets', () => {
  const r = parseRender(head(2, 1400) + mk(1, 'gno.land/r/demo/foo20', 1000, 300, 0, 700, 0, 'no', 'no', 'yes') + mk(2, 'gno.land/r/x/bar', 700, 0, 0, 700, 5, 'yes', 'yes', 'no'))
  assert.equal(r.markets.length, 2)
  assert.deepEqual(r.markets[0], { id: 1, path: 'gno.land/r/demo/foo20', totalSupplyAssets: 1000n, totalBorrowAssets: 300n, reserves: 0n, cash: 700n, badDebt: 0n, paused: false, tripped: false, hasPrice: true })
  assert.equal(r.markets[1].paused, true); assert.equal(r.markets[1].badDebt, 5n)
})
test('parseRender: throws on format drift instead of guessing', () => {
  assert.throws(() => parseRender('garbage'))
  assert.throws(() => parseRender(head(1, 0)))                                   // count mismatch
  assert.throws(() => parseRender(head(1, 0) + mk(1, 'p', 'x', 1, 1, 1, 1, 'no', 'no', 'no')))
})
test('parseQevalString decodes Go-quoted qeval output', () => {
  const md = head(0, 0)
  assert.equal(parseQevalString(`(${JSON.stringify(md)} string)`), md)
})
test('contract error extraction + hints', () => {
  const t = 'abci: panic: cribb: GRC20 registry adapter is not verified/implemented (stack...)'
  assert.equal(extractContractError(t), 'cribb: GRC20 registry adapter is not verified/implemented')
  assert.match(explain(t), /GRC20 registry/)
  assert.equal(extractContractError('cribb: market is paused"'), 'cribb: market is paused')
  assert.equal(explain('network down'), 'network down')
})
test('write argument encoding', () => {
  const p = { marketId: 3, amount: 2500000n, borrower: 'g1xyz', minShares: 0n, maxShares: MAX_U64, maxDebtShares: MAX_U64, minCollateralOut: 0n }
  assert.deepEqual(ABI.supply.args(p), ['3', '0']); assert.equal(ABI.supply.send(p), 2500000n)
  assert.deepEqual(ABI.withdraw.args(p), ['3', '2500000', '18446744073709551615'])
  assert.deepEqual(ABI.borrow.args(p), ['3', '2500000', '18446744073709551615'])
  assert.deepEqual(ABI.repay.args(p), ['3']); assert.equal(ABI.repay.send(p), 2500000n)
  assert.deepEqual(ABI.liquidate.args(p), ['3', 'g1xyz', '0'])
  assert.deepEqual(ABI.depositCollateral.args(p), ['3', '2500000'])
})
