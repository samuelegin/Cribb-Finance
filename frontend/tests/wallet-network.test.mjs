// Wallet network detection, selection mismatch, switching, and change watching (stubbed window.adena; proves logic, not Adena itself).
import test from 'node:test'
import assert from 'node:assert/strict'
import { NETWORKS } from '../src/lib/networks.js'
import { evaluateNetwork } from '../src/lib/walletNetwork.js'
import { switchWalletTo, watchWallet, validateNetwork } from '../src/lib/adena.js'

const { mainnet: MAIN, onyx: ONYX } = NETWORKS
const sleep = ms => new Promise(r => setTimeout(r, ms))
const acct = chainId => ({ status: 'success', data: { address: 'g1x', chainId } })

test('detects a mainnet wallet and an Onyx wallet', () => {
  assert.equal(evaluateNetwork({ selected: MAIN, wallet: { chainId: 'gnoland-1' } }).walletNetwork.id, 'mainnet')
  assert.equal(evaluateNetwork({ selected: ONYX, wallet: { chainId: 'onyx-1' } }).walletNetwork.id, 'onyx')
  assert.equal(evaluateNetwork({ selected: MAIN, wallet: { chainId: 'gnoland-1' } }).ok, true)
  assert.equal(evaluateNetwork({ selected: ONYX, wallet: { chainId: 'onyx-1' } }).ok, true)
})
test('unsupported wallet network is an error that names both supported networks', () => {
  const r = evaluateNetwork({ selected: ONYX, wallet: { chainId: 'test12' } })
  assert.equal(r.ok, false); assert.equal(r.reason, 'unsupported'); assert.equal(r.walletNetwork, null)
  assert.match(r.message, /test12/); assert.match(r.message, /gnoland-1/); assert.match(r.message, /onyx-1/)
  assert.equal(evaluateNetwork({ selected: ONYX, wallet: { chainId: undefined } }).reason, 'unsupported')
})
test('selected network and wallet network disagree -> blocked, in both directions, naming both', () => {
  const a = evaluateNetwork({ selected: MAIN, wallet: { chainId: 'onyx-1' } })
  assert.equal(a.ok, false); assert.equal(a.reason, 'wallet'); assert.match(a.message, /Onyx Testnet/); assert.match(a.message, /Gno Mainnet/)
  const b = evaluateNetwork({ selected: ONYX, wallet: { chainId: 'gnoland-1' } })
  assert.equal(b.ok, false); assert.equal(b.reason, 'wallet'); assert.equal(b.walletNetwork.id, 'mainnet')
})
test('RPC reporting another chain, or unreachable, blocks (even when the wallet matches)', () => {
  const a = evaluateNetwork({ selected: MAIN, wallet: { chainId: 'gnoland-1' }, rpc: { chainId: 'onyx-1' } })
  assert.equal(a.ok, false); assert.equal(a.reason, 'rpc'); assert.match(a.message, /onyx-1/)
  assert.equal(evaluateNetwork({ selected: MAIN, rpc: { error: 'timeout' } }).reason, 'rpc')
  assert.equal(evaluateNetwork({ selected: MAIN, wallet: null, rpc: { chainId: 'gnoland-1' } }).ok, true) // reads need no wallet
})
test('a network with config problems is never ok', () => {
  assert.equal(evaluateNetwork({ selected: { ...ONYX, problems: ['x'] }, wallet: { chainId: 'onyx-1' } }).reason, 'config')
  assert.equal(evaluateNetwork({ selected: null }).reason, 'config')
})

test('switch: Adena without SwitchNetwork -> instructions, no pretending', async () => {
  globalThis.window = { adena: { GetAccount: async () => acct('onyx-1') } }
  await assert.rejects(switchWalletTo(MAIN), e => e.kind === 'switch_unsupported' && /Open Adena/.test(e.message) && /gnoland-1/.test(e.message))
})
test('switch: Adena says success but the wallet chain did not change -> error, not success', async () => {
  let asked
  globalThis.window = { adena: { SwitchNetwork: async c => { asked = c; return { status: 'success' } }, GetAccount: async () => acct('onyx-1') } }
  await assert.rejects(switchWalletTo(MAIN), e => e.kind === 'wrong_network' && /still on “onyx-1”/.test(e.message))
  assert.equal(asked, 'gnoland-1')
})
test('switch: success only when GetAccount reports the target chain', async () => {
  let chain = 'onyx-1'
  globalThis.window = { adena: { SwitchNetwork: async c => { chain = c; return { status: 'success' } }, GetAccount: async () => acct(chain) } }
  assert.equal((await switchWalletTo(MAIN)).chainId, 'gnoland-1')
  assert.equal((await switchWalletTo(ONYX)).chainId, 'onyx-1')
})
test('switch: rejection in the wallet and unknown-network failure are typed', async () => {
  globalThis.window = { adena: { SwitchNetwork: async () => ({ status: 'failure', code: 4000, message: 'User rejected the request' }), GetAccount: async () => acct('onyx-1') } }
  await assert.rejects(switchWalletTo(MAIN), e => e.kind === 'rejected')
  globalThis.window = { adena: { SwitchNetwork: async () => ({ status: 'failure', message: 'Network not found' }), GetAccount: async () => acct('onyx-1') } }
  await assert.rejects(switchWalletTo(MAIN), e => e.kind === 'wrong_network' && /Network not found/.test(e.message))
})

test('wallet change by polling: chain change fires once, no change fires nothing, unsubscribe stops it', async () => {
  let chain = 'onyx-1', n = 0
  globalThis.window = { adena: { GetAccount: async () => acct(chain) } }
  const stop = watchWallet(() => n++, { intervalMs: 10 })
  await sleep(50); assert.equal(n, 0)
  chain = 'gnoland-1'; await sleep(50); assert.equal(n, 1)
  await sleep(50); assert.equal(n, 1)
  stop(); chain = 'onyx-1'; await sleep(50); assert.equal(n, 1)
})
test('wallet change by Adena events: both events are registered and fire the callback; muted after unsubscribe', async () => {
  const handlers = {}
  globalThis.window = { adena: { GetAccount: async () => acct('onyx-1'), On: (ev, cb) => { handlers[ev] = cb } } }
  let n = 0
  const stop = watchWallet(() => n++, { intervalMs: 100000 })
  assert.deepEqual(Object.keys(handlers).sort(), ['changedAccount', 'changedNetwork'])
  handlers.changedNetwork(); handlers.changedAccount(); assert.equal(n, 2)
  stop(); handlers.changedNetwork(); assert.equal(n, 2)
})
test('wallet disconnect / lock is also a change', async () => {
  let ok = true, n = 0
  globalThis.window = { adena: { GetAccount: async () => (ok ? acct('onyx-1') : { status: 'failure', message: 'locked' }) } }
  const stop = watchWallet(() => n++, { intervalMs: 10 })
  await sleep(40); ok = false; await sleep(40); stop(); assert.equal(n, 1)
})
test('validateNetwork with a wallet on the wrong chain never touches the RPC', async () => {
  let fetched = false
  globalThis.fetch = async () => { fetched = true; throw new Error('should not be called') }
  const v = await validateNetwork({ address: 'g1x', chainId: 'onyx-1' }, MAIN)
  assert.equal(v.ok, false); assert.equal(v.reason, 'wallet'); assert.equal(fetched, false)
})
