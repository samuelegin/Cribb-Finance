// Network-specific reads and writes against a fake JSON-RPC layer with one fake chain per network.
// Proves: each call goes to its own network's RPC and realm, data never crosses, an RPC on the wrong chain yields nothing,
// and a transaction is only sent to the selected network with a wallet on that same network.
import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { NETWORKS } from '../src/lib/networks.js'
import { resetChainChecks } from '../src/lib/rpc.js'
import { fetchMarkets, fetchPosition, fetchOracle, realmStatus, verifiedRealmAddress, writeTx, approveCollateral } from '../src/lib/cribb.js'
import { deriveRealmAddress } from '../src/lib/realmAddress.js'
import { setActiveNetwork, getActiveNetwork, subscribeNetwork } from '../src/lib/activeNetwork.js'

const { mainnet: MAIN, onyx: ONYX } = NETWORKS
const fx = n => fs.readFileSync(new URL(`./fixtures/${n}.txt`, import.meta.url), 'utf8')
const wrap = s => `(${JSON.stringify(s)} string)`
const marketA = JSON.parse(fx('market'))                                         // the "Onyx" market 1
const marketB = { ...marketA, id: '2', tokenPath: 'gno.land/r/other/tok.OTH', totalSupplyAssets: '777' }  // a different "mainnet" market
const hex = 'ab'.repeat(32)

let calls, chains
function fakeChains(spec) {
  calls = []; chains = spec; resetChainChecks()
  globalThis.fetch = async (url, init) => {
    const { method, params } = JSON.parse(init.body)
    calls.push({ url, method, params: method === 'abci_query' ? { path: params.path, data: atob(params.data) } : params })
    const c = chains[url]; assert.ok(c, `unexpected RPC host ${url}`)
    let result
    if (method === 'status') result = { node_info: { network: c.chainId }, sync_info: { latest_block_height: String(c.height ?? 100) } }
    else if (method === 'tx') result = c.tx ? c.tx(params) : null
    else if (method === 'abci_query') {
      try {
        const out = params.path === 'vm/qfile' ? c.qfile(atob(params.data)) : params.path === 'vm/qeval' ? c.qeval(atob(params.data)) : ''
        result = { response: { ResponseBase: { Data: btoa(out) } } }
      } catch (e) { result = { response: { ResponseBase: { Error: { value: e.message } } } } }
    }
    return { ok: true, status: 200, json: async () => ({ jsonrpc: '2.0', id: 1, result }) }
  }
}
beforeEach(() => { delete globalThis.window; try { globalThis.localStorage = undefined } catch {} })
const both = () => ({
  [ONYX.rpc]: { chainId: 'onyx-1', qfile: () => 'package', qeval: e => /MarketCount/.test(e) ? '(1 uint64)' : /MarketJSON/.test(e) ? wrap(JSON.stringify(marketA)) : /OracleJSON/.test(e) ? wrap(fx('oracle')) : wrap(fx('position')) },
  [MAIN.rpc]: { chainId: 'gnoland-1', qfile: () => 'package', qeval: e => /MarketCount/.test(e) ? '(1 uint64)' : /MarketJSON/.test(e) ? wrap(JSON.stringify(marketB)) : /OracleJSON/.test(e) ? wrap(fx('oracle').replace(/2000000000000/g, '3000000000000')) : wrap(fx('position_empty')) },
})

test('market data is read from the selected network only and never mixed', async () => {
  fakeChains(both())
  const o = await fetchMarkets(ONYX)
  assert.deepEqual(calls.map(c => c.url).filter((u, i, a) => a.indexOf(u) === i), [ONYX.rpc])
  assert.equal(o[0].id, 1); assert.equal(o[0].path, 'gno.land/r/test/cribbtok.CTK')
  calls.length = 0
  const m = await fetchMarkets(MAIN)
  assert.deepEqual(calls.map(c => c.url).filter((u, i, a) => a.indexOf(u) === i), [MAIN.rpc])
  assert.equal(m[0].id, 2); assert.equal(m[0].path, 'gno.land/r/other/tok.OTH'); assert.equal(m[0].totalSupplyAssets, 777n)
})
test('queries target the network’s own realm path', async () => {
  const other = { ...MAIN, realm: 'gno.land/r/g1othernamespace/cribb' }
  fakeChains(both())
  await fetchMarkets(other)
  const qs = calls.filter(c => c.method === 'abci_query').map(c => c.params.data)
  assert.ok(qs.length >= 2 && qs.every(q => q.startsWith('gno.land/r/g1othernamespace/cribb.')))
  assert.ok(!qs.some(q => q.startsWith(ONYX.realm + '.')))
})
test('positions and oracle views come from the selected network’s RPC', async () => {
  fakeChains(both())
  const user = 'g1' + 'q'.repeat(38)
  const p = await fetchPosition(MAIN, 2, user)
  assert.equal(p.collateral, 0n); assert.ok(calls.every(c => c.url === MAIN.rpc))
  calls.length = 0
  const o = await fetchOracle(MAIN, 2)
  assert.ok(o.reporters.every(r => r.price === 3000000000000n)); assert.ok(calls.every(c => c.url === MAIN.rpc))
  calls.length = 0
  assert.equal((await fetchOracle(ONYX, 1)).reporters[0].price, 2000000000000n)
  assert.ok(calls.every(c => c.url === ONYX.rpc))
})
test('an RPC that reports the wrong chain returns no data and no query is sent', async () => {
  const spec = both(); spec[MAIN.rpc].chainId = 'onyx-1'
  fakeChains(spec)
  await assert.rejects(fetchMarkets(MAIN), /reports chain “onyx-1”, expected “gnoland-1”/)
  assert.ok(calls.every(c => c.method === 'status'))
})
test('mainnet realm not yet on-chain: realmStatus reports not deployed, with the chain’s error', async () => {
  const spec = both(); spec[MAIN.rpc].qfile = () => { throw new Error('package not found') }
  fakeChains(spec)
  const r = await realmStatus(MAIN)
  assert.equal(r.deployed, false); assert.match(r.error, /package not found/)
  assert.equal((await realmStatus(ONYX)).deployed, true)
})
test('realm address: derived from the path, matches the known Onyx address, cross-checked against the deployment', async () => {
  assert.equal(await deriveRealmAddress(ONYX.realm), ONYX.realmAddr)
  const good = await deriveRealmAddress(MAIN.realm)
  const spec = both(); spec[MAIN.rpc].qeval = e => /RealmAddress/.test(e) ? wrap(good) : ''
  fakeChains(spec)
  assert.equal(await verifiedRealmAddress(MAIN), good)
  spec[MAIN.rpc].qeval = e => wrap('g1' + 'q'.repeat(38))
  fakeChains(spec)
  await assert.rejects(verifiedRealmAddress(MAIN), /derives/)
  spec[MAIN.rpc].qeval = e => wrap(good)
  fakeChains(spec)
  await assert.rejects(verifiedRealmAddress({ ...MAIN, realmAddr: 'g1' + 'q'.repeat(38) }), /configured realm address/)
})

function wallet(chainId, log = []) {
  globalThis.window = { adena: {
    GetAccount: async () => ({ status: 'success', data: { address: 'g1' + 'q'.repeat(38), chainId } }),
    DoContract: async tx => { log.push(tx); return { status: 'success', data: { hash: hex } } },
  } }
  return log
}
const confirmed = { height: '101', tx_result: {} }
test('a transaction goes to the selected network’s realm, via the wallet, only after both chains check out', async () => {
  for (const [net, chain] of [[MAIN, 'gnoland-1'], [ONYX, 'onyx-1']]) {
    const spec = both(); spec[net.rpc].tx = () => confirmed
    fakeChains(spec)
    const log = wallet(chain)
    const states = []
    const r = await writeTx(net, 'supply', { marketId: 1, amount: 5n, minShares: 0n }, s => states.push(s.phase))
    assert.equal(log.length, 1); assert.equal(log[0].messages[0].value.pkg_path, net.realm); assert.equal(log[0].messages[0].value.func, 'Supply')
    assert.deepEqual(states, ['signing', 'pending', 'confirmed']); assert.equal(r.network, net.id)
    assert.ok(calls.every(c => c.url === net.rpc), 'no call touched the other network')
  }
})
test('token approval is sent to the selected network too', async () => {
  const spec = both(); spec[MAIN.rpc].tx = () => confirmed
  fakeChains(spec)
  const log = wallet('gnoland-1')
  await approveCollateral(MAIN, 'gno.land/r/other/tok.OTH', 'g1' + 'q'.repeat(38), 10n)
  assert.equal(log[0].messages[0].value.pkg_path, 'gno.land/r/other/tok')
  assert.ok(calls.every(c => c.url === MAIN.rpc))
})
test('selected mainnet + wallet on Onyx: nothing is signed and nothing is redirected to Onyx', async () => {
  fakeChains(both())
  const log = wallet('onyx-1')
  await assert.rejects(writeTx(MAIN, 'supply', { marketId: 1, amount: 5n, minShares: 0n }), e => e.kind === 'wrong_network')
  assert.equal(log.length, 0); assert.equal(calls.length, 0)
})
test('selected Onyx + wallet on mainnet: nothing is signed', async () => {
  fakeChains(both())
  const log = wallet('gnoland-1')
  await assert.rejects(writeTx(ONYX, 'supply', { marketId: 1, amount: 5n, minShares: 0n }), e => e.kind === 'wrong_network')
  assert.equal(log.length, 0)
})
test('wallet on an unsupported chain: nothing is signed', async () => {
  fakeChains(both())
  const log = wallet('test12')
  await assert.rejects(writeTx(ONYX, 'supply', { marketId: 1, amount: 5n, minShares: 0n }), e => e.kind === 'wrong_network' && /not support/.test(e.message))
  assert.equal(log.length, 0)
})
test('wallet matches but the RPC is on the wrong chain: nothing is signed', async () => {
  const spec = both(); spec[MAIN.rpc].chainId = 'onyx-1'
  fakeChains(spec)
  const log = wallet('gnoland-1')
  await assert.rejects(writeTx(MAIN, 'supply', { marketId: 1, amount: 5n, minShares: 0n }), e => e.kind === 'wrong_network' && /reports chain/.test(e.message))
  assert.equal(log.length, 0)
})
test('the app-level network choice notifies subscribers and rejects unknown ids', () => {
  const seen = []
  const off = subscribeNetwork(n => seen.push(n.id))
  setActiveNetwork('mainnet'); setActiveNetwork('mainnet'); setActiveNetwork('onyx')
  assert.deepEqual(seen, ['mainnet', 'onyx']); assert.equal(getActiveNetwork().id, 'onyx')
  assert.throws(() => setActiveNetwork('goerli'), /Unknown network/)
  off(); setActiveNetwork('mainnet'); assert.deepEqual(seen, ['mainnet', 'onyx']); setActiveNetwork('onyx')
})
