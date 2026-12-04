// Ties src/lib/abi.js to the Stage B realm source shipped in ../contracts. If the realm's exports change this test
// fails instead of the UI silently calling a wrong function.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ABI, GRC20, validTokenKey } from '../src/lib/abi.js'

const dir = path.resolve('..', 'contracts', 'r', 'g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm', 'cribb')
const have = fs.existsSync(dir)
const read = f => fs.readFileSync(path.join(dir, f), 'utf8')

function bodies(src) {
  const out = {}
  const re = /^func (\w+)\(([^)]*)\)([^{\n]*)\{/gm
  let m
  while ((m = re.exec(src))) {
    let i = re.lastIndex, d = 1
    while (d && i < src.length) { if (src[i] === '{') d++; else if (src[i] === '}') d--; i++ }
    out[m[1]] = { params: m[2].replace(/\s+/g, ' ').trim(), ret: m[3].trim(), body: src.slice(re.lastIndex, i) }
  }
  return out
}
const files = ['actions.gno', 'market_args.gno', 'views.gno', 'render.gno']
const fns = have ? Object.assign({}, ...files.map(f => bodies(read(f)))) : {}
const exported = Object.keys(fns).filter(n => /^[A-Z]/.test(n))
// "a, b uint64, c string" -> ['uint64','uint64','string'] (Go groups names sharing a type)
function paramTypes(params) {
  const parts = params.split(',').map(x => x.trim()).filter(Boolean)
  const types = []
  let pending = 0
  for (const p of parts) {
    const bits = p.split(/\s+/)
    if (bits.length === 1) pending++
    else { types.push(...Array(pending + 1).fill(bits.slice(1).join(' '))); pending = 0 }
  }
  assert.equal(pending, 0, 'unparsed parameters in ' + params)
  return types
}
const userTypes = n => { const t = paramTypes(fns[n].params); return t[0] === 'realm' ? t.slice(1) : t }
const isPayable = n => { const f = fns[n]; const w = f.body.match(/(\w+With)\(cur/); return /mustAttachedUgnot/.test(f.body + (w ? fns[w[1]].body : '')) }
const GO = { u64: 'uint64', addr: 'address', string: 'string' }

test('realm sources present', { skip: !have }, () => assert.ok(exported.length > 0))

for (const [key, e] of Object.entries(ABI)) {
  if (!e) continue
  if (e.kinds) {
    test(`ABI.${key} -> ${e.func}: read signature (no crossing, kinds match Go parameter types)`, { skip: !have }, () => {
      const f = fns[e.func]; assert.ok(f, `realm does not export ${e.func}`)
      assert.ok(!/^cur realm/.test(f.params), 'a read must not be a crossing function')
      assert.deepEqual(e.kinds.map(k => GO[k]), paramTypes(f.params), `${e.func} argument kinds`)
      assert.equal(isPayable(e.func), false)
    })
  } else {
    test(`ABI.${key} -> ${e.func}: write signature, payability`, { skip: !have }, () => {
      const f = fns[e.func]; assert.ok(f, `realm does not export ${e.func}`)
      assert.match(f.params, /^cur realm/, 'must be a crossing function')
      const p = { marketId: 1, amount: 5n, borrower: 'g1abc', minShares: 0n, maxShares: 9n, maxDebtShares: 9n, minCollateralOut: 0n,
        path: 'gno.land/r/x.Y', ltvBps: 1, liqBps: 1, bonusBps: 1, baseBps: 1, slopeLowBps: 1, slopeHighBps: 1, kinkBps: 1, reserveFactorBps: 1, dec: 6, maxPriceAgeBlocks: 1, maxPriceJumpBps: 1, minDebtUgnot: 1n, quorum: 2 }
      assert.equal(e.args(p).length, userTypes(e.func).length, `${e.func} argument count`)
      assert.equal(!!e.send, isPayable(e.func), `${e.func} payable flag`)
    })
  }
}

test('CreateMarketSimple: primitives only (a MsgCall cannot carry a struct), key first then 13 uint64', { skip: !have }, () => {
  const t = userTypes('CreateMarketSimple')
  assert.equal(t[0], 'string'); assert.ok(t.slice(1).every(x => x === 'uint64')); assert.equal(t.length, 14)
  assert.ok(!t.some(x => /RiskConfig/.test(x)))
  assert.match(fns.CreateMarket.params, /cfg pcribb\.RiskConfig/, 'the struct form still exists for realms')
})

test('the realm exports exactly the expected functions', { skip: !have }, () => {
  assert.deepEqual(exported.sort(), ['AcceptAdmin', 'AddReporter', 'Borrow', 'CreateMarket', 'CreateMarketSimple', 'DepositCollateral', 'Liquidate', 'MarketCount', 'MarketJSON', 'OracleJSON', 'PauseMarket', 'PositionJSON', 'PreviewBorrowShares', 'PreviewSupplyShares', 'PreviewWithdrawShares', 'ProposeAdmin', 'RealmAddress', 'RecoverOracle', 'RemoveReporter', 'Render', 'Repay', 'SubmitPrice', 'Supply', 'UnpauseMarket', 'Withdraw', 'WithdrawCollateral'])
})

test('GRC20 convention matches the token fixture realm (upstream foo20 shape)', { skip: !have }, () => {
  const tok = bodies(fs.readFileSync(path.resolve('..', 'contracts', 'r', 'test', 'cribbtok', 'cribbtok.gno'), 'utf8'))
  assert.deepEqual(paramTypes(tok.Approve.params), ['realm', 'address', 'int64'])
  assert.deepEqual(paramTypes(tok.BalanceOf.params), ['address'])
  assert.equal(tok.BalanceOf.ret, 'int64')
  assert.equal(GRC20.approve.func, 'Approve'); assert.equal(GRC20.balanceOf.func, 'BalanceOf')
  assert.throws(() => GRC20.approve.args({ spender: 'g1x', amount: 2n ** 63n }), /int64/)
  assert.deepEqual(GRC20.approve.args({ spender: 'g1x', amount: 5n }), ['g1x', '5'])
})

// The same good/bad table the Go test uses (grc20_integration_test.gno: TestValidTokenKey) must give the same answers here.
test('validTokenKey agrees with the Go validator on the Go test table', { skip: !have }, () => {
  const src = read('grc20_integration_test.gno')
  const list = name => { const m = src.match(new RegExp(name + ' := \\[\\]string\\{([^}]*)\\}')); assert.ok(m, name)
    return [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"|(keyCTK8?)/g)].map(x => x[2] ? { keyCTK: 'gno.land/r/test/cribbtok.CTK', keyCTK8: 'gno.land/r/test/cribbtok8.CTK8' }[x[2]] : JSON.parse(`"${x[1]}"`)) }
  const good = list('good'), bad = list('bad')
  assert.ok(good.length >= 4 && bad.length >= 10)
  for (const k of good) assert.ok(validTokenKey(k), 'good: ' + JSON.stringify(k))
  for (const k of bad) assert.ok(!validTokenKey(k), 'bad: ' + JSON.stringify(k))
})
