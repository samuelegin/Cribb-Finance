import { test } from 'node:test'
import assert from 'node:assert/strict'
import { oracleStatus } from '../src/lib/oracleStatus.js'

test('a historical price alone is never Healthy', () => {
  const m = (usable, unusableReason = null) => ({ hasPrice: true, tripped: false, oracleUsable: usable, detail: { oracle: { unusableReason } } })
  assert.equal(oracleStatus(m(true)), 'Healthy')
  assert.equal(oracleStatus(m(false, 'cribb: oracle price is stale')), 'Stale')
  assert.equal(oracleStatus(m(null)), 'Unchecked')
  assert.equal(oracleStatus({ hasPrice: false }), 'Unavailable')
})
