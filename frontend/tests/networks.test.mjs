// Network registry: safe defaults, env overrides, fail-closed validation. Pure; no I/O.
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildNetworks, networkByChainId, MAINNET, ONYX, REALM_PATH, NETWORKS, DEFAULT_NETWORK_ID, txUrl } from '../src/lib/networks.js'

test('defaults: both networks are present with their own chain id, RPC and status', () => {
  const n = buildNetworks({})
  assert.equal(n.mainnet.chainId, 'gnoland-1'); assert.equal(n.mainnet.rpc, 'https://rpc.gno.land')
  assert.equal(n.onyx.chainId, 'onyx-1'); assert.equal(n.onyx.rpc, 'https://rpc.onyx.testnets.gno.land:443')
  assert.equal(n.mainnet.realm, REALM_PATH); assert.equal(n.onyx.realm, REALM_PATH)
  assert.equal(n.mainnet.deployment.status, 'pending'); assert.equal(n.onyx.deployment.status, 'deployed')
  assert.equal(n.mainnet.isTestnet, false); assert.equal(n.onyx.isTestnet, true)
  assert.deepEqual([n.mainnet.problems, n.onyx.problems], [[], []])
})
test('the Onyx realm address is NOT reused for mainnet: mainnet has none until it is resolved from the deployment', () => {
  const n = buildNetworks({})
  assert.equal(n.onyx.realmAddr, 'g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2')
  assert.equal(n.mainnet.realmAddr, '')
})
test('no explorer URL is invented for either network', () => {
  const n = buildNetworks({})
  assert.equal(n.mainnet.explorer, ''); assert.equal(n.onyx.explorer, '')
  assert.equal(txUrl(n.onyx, 'abc'), null)
  assert.equal(txUrl(buildNetworks({ VITE_ONYX_EXPLORER_URL: 'https://x.example/' }).onyx, 'abc'), 'https://x.example/tx/abc')
})
test('per-network overrides apply only to their own network', () => {
  const n = buildNetworks({ VITE_MAINNET_RPC_URL: 'https://m.example', VITE_ONYX_RPC_URL: 'https://o.example:443/' })
  assert.equal(n.mainnet.rpc, 'https://m.example'); assert.equal(n.onyx.rpc, 'https://o.example:443')
})
test('legacy VITE_GNO_* / VITE_REALM variables still configure Onyx and never mainnet', () => {
  const n = buildNetworks({ VITE_GNO_CHAIN_ID: 'onyx-1', VITE_GNO_RPC_URL: 'https://legacy.example', VITE_REALM_ADDR: 'g1' + 'q'.repeat(38) })
  assert.equal(n.onyx.rpc, 'https://legacy.example'); assert.equal(n.onyx.realmAddr, 'g1' + 'q'.repeat(38))
  assert.equal(n.mainnet.rpc, 'https://rpc.gno.land'); assert.equal(n.mainnet.realmAddr, '')
  assert.deepEqual(n.onyx.problems, [])
})
test('a legacy chain id that is not onyx-1 is a config problem (chain ids cannot be overridden)', () => {
  const n = buildNetworks({ VITE_GNO_CHAIN_ID: 'gnoland-1' })
  assert.equal(n.onyx.chainId, 'onyx-1'); assert.equal(n.onyx.problems.length, 1); assert.match(n.onyx.problems[0], /fixed/)
  assert.equal(n.mainnet.problems.length, 0)
})
test('invalid overrides fail closed (reported as problems, never silently fixed)', () => {
  const n = buildNetworks({ VITE_MAINNET_RPC_URL: 'http://evil.example', VITE_MAINNET_REALM: 'not/a/realm', VITE_MAINNET_REALM_ADDR: 'nope', VITE_MAINNET_DEPLOYMENT_STATUS: 'live' })
  assert.equal(n.mainnet.problems.length, 4)
  assert.equal(n.onyx.problems.length, 0)
})
test('http is accepted only for localhost', () => {
  assert.deepEqual(buildNetworks({ VITE_ONYX_RPC_URL: 'http://localhost:26657' }).onyx.problems, [])
  assert.equal(buildNetworks({ VITE_ONYX_RPC_URL: 'http://10.0.0.1:26657' }).onyx.problems.length, 1)
})
test('chain id lookup identifies each supported chain and rejects everything else', () => {
  assert.equal(networkByChainId('gnoland-1').id, MAINNET); assert.equal(networkByChainId('onyx-1').id, ONYX)
  for (const x of ['', undefined, null, 'test12', 'gnoland', 'ONYX-1', 'dev']) assert.equal(networkByChainId(x), null)
})
test('built-in registry is frozen and Onyx stays the default network', () => {
  assert.ok(Object.isFrozen(NETWORKS) && Object.isFrozen(NETWORKS.mainnet))
  assert.equal(DEFAULT_NETWORK_ID, 'onyx')
})
