import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceStatus, onChainLabel, oracleActionBlock, REFERENCE_DISCLOSURE, MAX_REPORT_AGE_MS } from '../src/lib/sourceStatus.js'

const NOW = Date.parse('2026-12-06T16:00:00Z')
const rep = (state, checkedAt = '2026-12-06T15:55:00Z') => ({ version: 1, markets: { 1: { state, checkedAt, source: 'gnoswap-mainnet-reference' } } })
const m = (o = {}) => ({ id: 1, hasPrice: true, tripped: false, oracleUsable: true, detail: { oracle: { unusableReason: null } }, ...o })

test('exact disclosure wording', () => assert.equal(REFERENCE_DISCLOSURE, 'Mainnet reference price \u2014 not Onyx-native market pricing.'))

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
test('source failure never blocks repayment (or anything else); only the realm price gate blocks borrowing', () => {
  const states = [m(), m({ oracleUsable: false }), m({ tripped: true }), m({ hasPrice: false }), m({ oracleUsable: null })]
  for (const x of states) for (const k of ['repay', 'supply', 'withdraw', 'depositCollateral', 'withdrawCollateral', 'liquidate']) assert.equal(oracleActionBlock(k, x), null, `${k}`)
  assert.equal(oracleActionBlock('borrow', m()), null)
  assert.match(oracleActionBlock('borrow', m({ oracleUsable: false })), /Borrowing blocked/)
  // the function takes no source-health input at all: a failing updater cannot disable anything
  assert.equal(oracleActionBlock.length, 2)
})
