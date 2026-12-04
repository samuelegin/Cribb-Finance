// Run: node --test tests/
// Unit tests for pure helpers and for the wallet/transaction state machine against a STUBBED wallet+RPC.
// Stubs live only in this file; they are not part of the app bundle and prove logic, not chain behaviour.
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseUnits, formatUnits } from '../src/lib/units.js'

test('parseUnits is exact and rejects over-precision / garbage', () => {
  assert.equal(parseUnits('1.5', 6), 1500000n)
  assert.equal(parseUnits('0.000001', 6), 1n)
  assert.equal(parseUnits('1.0000001', 6), null)
  assert.equal(parseUnits('abc', 6), null)
  assert.equal(parseUnits('', 6), null)
  assert.equal(parseUnits('18.5', 18), 18500000000000000000n)
})
test('formatUnits', () => {
  assert.equal(formatUnits(1500000n, 6), '1.5')
  assert.equal(formatUnits(null, 6), '—')
  assert.equal(formatUnits(1234567890n, 6), '1,234.5678')
})

// Config is read from import.meta.env at import time; under node it is empty, so CHAIN_ID is ''.
// We therefore test the parts that do not depend on a configured chain.
const adena = await import('../src/lib/adena.js')

test('no wallet -> typed no_wallet error', async () => {
  delete globalThis.window
  await assert.rejects(adena.getAccount(), e => e.kind === 'no_wallet')
  await assert.rejects(adena.connect(), e => e.kind === 'no_wallet')
})
test('connect rejected in wallet -> rejected', async () => {
  globalThis.window = { adena: { AddEstablish: async () => ({ status: 'failure', code: 4000, message: 'User rejected the request' }) } }
  await assert.rejects(adena.connect(), e => e.kind === 'rejected')
})
test('locked wallet -> locked', async () => {
  globalThis.window = { adena: { GetAccount: async () => ({ status: 'failure', message: 'Wallet is locked' }) } }
  await assert.rejects(adena.getAccount(), e => e.kind === 'locked')
})
test('validateNetwork refuses when chain id is not configured', async () => {
  const v = await adena.validateNetwork({ address: 'g1x', chainId: 'whatever' })
  assert.equal(v.ok, false); assert.equal(v.reason, 'config')
})
test('sendCall never reaches the wallet when network is invalid (no tx sent)', async () => {
  let called = false
  globalThis.window = { adena: { GetAccount: async () => ({ status: 'success', data: { address: 'g1x', chainId: 'other' } }), DoContract: async () => { called = true } } }
  await assert.rejects(adena.sendCall({ pkg: 'p', func: 'F' }), e => e.kind === 'wrong_network')
  assert.equal(called, false)
})
