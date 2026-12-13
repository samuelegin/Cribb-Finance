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

// The app's network registry is built from env with safe defaults (see tests/networks.test.mjs); the wallet layer takes the
// network explicitly. These tests use the built-in defaults under node (no import.meta.env).
import { NETWORKS } from '../src/lib/networks.js'
const adena = await import('../src/lib/adena.js')
const ONYX = NETWORKS.onyx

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
test('validateNetwork refuses a network whose configuration is invalid', async () => {
  const v = await adena.validateNetwork({ address: 'g1x', chainId: 'onyx-1' }, { ...ONYX, problems: ['bad rpc'] })
  assert.equal(v.ok, false); assert.equal(v.reason, 'config')
})
test('sendCall never reaches the wallet when the wallet is on another chain (no tx sent)', async () => {
  let called = false
  globalThis.window = { adena: { GetAccount: async () => ({ status: 'success', data: { address: 'g1x', chainId: 'other' } }), DoContract: async () => { called = true } } }
  await assert.rejects(adena.sendCall({ net: ONYX, pkg: 'p', func: 'F' }), e => e.kind === 'wrong_network')
  assert.equal(called, false)
})
test('sendCall without a network sends nothing', async () => {
  let called = false
  globalThis.window = { adena: { GetAccount: async () => ({ status: 'success', data: { address: 'g1x', chainId: 'onyx-1' } }), DoContract: async () => { called = true } } }
  await assert.rejects(adena.sendCall({ pkg: 'p', func: 'F' }), e => e.kind === 'wrong_network')
  assert.equal(called, false)
})
