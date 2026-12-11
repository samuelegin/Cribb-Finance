import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceStatus, onChainLabel, oracleActionBlock, REFERENCE_DISCLOSURE, MAX_REPORT_AGE_MS } from '../src/lib/sourceStatus.js'

const NOW = Date.parse('2026-12-06T16:00:00Z')
const rep = (state, checkedAt = '2026-12-06T15:55:00Z') => ({ version: 1, markets: { 1: { state, checkedAt, source: 'gnoswap-mainnet-reference' } } })
const m = (o = {}) => ({ id: 1, hasPrice: true, tripped: false, oracleUsable: true, detail: { oracle: { unusableReason: null } }, ...o })

test('exact disclosure wording', () => assert.equal(REFERENCE_DISCLOSURE, 'Demo oracle \u2014 prices are set by the Cribb team, not derived from a market.'))

test('no report, malformed report or unknown market: source is "not reported", never healthy', () => {
  for (const r of [null, undefined, {}, 'x', { version: 2, markets: {} }, { version: 1, markets: {} }, rep('healthy', 'garbage'), rep('fine'), rep('healthy', '2026-12-06T17:00:00Z')]) {
    const s = sourceStatus(r, 1, NOW)
    assert.equal(s.state, 'not_reported'); assert.match(s.label, /not reported \(unverified\)/)
  }
  assert.equal(sourceStatus(rep('healthy'), 2, NOW).state, 'not_reported')
})
test('fresh reports map to the three source states', () => {
  assert.deepEqual(['healthy', 'source_unavailable', 'insufficient_liquidity'].map(s => sourceStatus(rep(s), 1, NOW).state), ['healthy', 'source_unavailable', 'insufficient_liquidity'])
  assert.equal(sourceStatus(rep('insufficient_liquidity'), 1, NOW).label, 'Insufficient liquidity at source')
  assert.equal(sourceStatus(rep('source_unavailable'), 1, NOW).label, 'Source unavailable')
})
test('an old "healthy" report is not shown as healthy', () => {
  const old = new Date(NOW - MAX_REPORT_AGE_MS - 1000).toISOString()
  const s = sourceStatus(rep('healthy', old), 1, NOW)
  assert.equal(s.state, 'report_stale'); assert.doesNotMatch(s.label, /source healthy/)
})
test('on-chain labels are distinct from source labels', () => {
  assert.equal(onChainLabel(m()), 'On-chain oracle usable')
  assert.equal(onChainLabel(m({ oracleUsable: false, detail: { oracle: { unusableReason: 'cribb: oracle price is stale' } } })), 'Stale on-chain oracle')
  assert.equal(onChainLabel(m({ tripped: true })), 'Tripped oracle')
  assert.equal(onChainLabel(m({ hasPrice: false })), 'No usable on-chain price')
  assert.equal(onChainLabel(m({ oracleUsable: null })), 'On-chain status not checked')
})
test('source failure never blocks repayment, supply, withdraw or deposit; only the realm price gate blocks price-gated actions', () => {
  const states = [m(), m({ oracleUsable: false }), m({ tripped: true }), m({ hasPrice: false }), m({ oracleUsable: null })]
  for (const x of states) for (const k of ['repay', 'supply', 'withdraw', 'depositCollateral']) assert.equal(oracleActionBlock(k, x), null, `${k}`)
  assert.equal(oracleActionBlock('borrow', m()), null)
  assert.match(oracleActionBlock('borrow', m({ oracleUsable: false })), /Borrowing blocked/)
  // the function takes no source-health input at all: a failing updater cannot disable anything
  assert.equal(oracleActionBlock.length, 2)
})
// Regression: the realm's WithdrawCollateral and Liquidate revert without a usable price (engine.gno oraclePrice),
// so the UI must not offer a transaction that is certain to fail. The old test asserted they were never blocked.
test('collateral withdrawal and liquidation are blocked when the price is known to be unusable', () => {
  for (const [k, word] of [['withdrawCollateral', /Collateral withdrawal blocked/], ['liquidate', /Liquidation blocked/]]) {
    assert.equal(oracleActionBlock(k, m()), null, `${k} usable`)
    assert.match(oracleActionBlock(k, m({ oracleUsable: false, detail: { oracle: { unusableReason: 'cribb: oracle price is stale' } } })), word)
    assert.match(oracleActionBlock(k, m({ tripped: true })), word)
    assert.match(oracleActionBlock(k, m({ hasPrice: false })), word)
    assert.equal(oracleActionBlock(k, m({ oracleUsable: null })), null, `${k} unchecked must not block an exit`)
  }
})

// Contract rule (engine.gno withdrawCollateral): no debt -> no price needed. The UI must not block that exit,
// while a position that does carry debt stays gated exactly as before.
test('a position without debt may always withdraw collateral, whatever the oracle says', () => {
  const broken = [m({ oracleUsable: false }), m({ tripped: true }), m({ hasPrice: false }), m({ oracleUsable: null })]
  for (const x of broken) {
    assert.equal(oracleActionBlock('withdrawCollateral', x, false), null)
    if (x.oracleUsable !== null) assert.match(oracleActionBlock('withdrawCollateral', x, true), /Collateral withdrawal blocked/)
    if (x.oracleUsable !== null) assert.match(oracleActionBlock('withdrawCollateral', x), /Collateral withdrawal blocked/, 'unknown debt keeps the safe default')
  }
  // hasDebt never relaxes the price gate for borrowing or liquidation
  assert.match(oracleActionBlock('borrow', m({ oracleUsable: false }), false), /Borrowing blocked/)
  assert.match(oracleActionBlock('liquidate', m({ oracleUsable: false }), false), /Liquidation blocked/)
})
