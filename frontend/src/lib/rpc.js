// JSON-RPC / ABCI client. EVERY function takes the network explicitly: there is no module-level RPC or realm, so a
// read can only ever go to the network the caller named. Before the first read from a network, and again every 15s,
// the endpoint's own reported chain id is checked against the network's chain id; a mismatch throws and no data is returned.
let id = 0
const FRESH_MS = 15000
const chainChecks = new Map() // net.id -> { at, promise }

async function jsonrpc(net, method, params) {
  if (!net || !net.rpc) throw new Error('RPC endpoint not configured')
  const res = await fetch(net.rpc, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) })
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`)
  const j = await res.json()
  if (j.error) throw new Error(j.error.message || j.error.data || 'RPC error')
  return j.result
}
const b64 = s => btoa(unescape(encodeURIComponent(s)))
const unb64 = s => decodeURIComponent(escape(atob(s)))

/** The chain id the network's RPC reports (live, not cached). */
export const networkId = async net => (await jsonrpc(net, 'status', {}))?.node_info?.network

/** Throws unless the network's RPC reports the network's own chain id. Cached briefly; failures are never cached. */
export async function assertRpcChain(net) {
  const hit = chainChecks.get(net.id)
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.promise
  const promise = (async () => {
    const seen = await networkId(net)
    if (seen !== net.chainId) throw new Error(`${net.name} RPC reports chain “${seen}”, expected “${net.chainId}”`)
  })()
  chainChecks.set(net.id, { at: Date.now(), promise })
  try { await promise } catch (e) { chainChecks.delete(net.id); throw e }
}
export const resetChainChecks = () => chainChecks.clear()

export async function abciQuery(net, path, data) {
  await assertRpcChain(net)
  const r = (await jsonrpc(net, 'abci_query', { path, data: b64(data) })).response
  const err = r?.ResponseBase?.Error ?? r?.Error
  if (err) throw new Error(typeof err === 'string' ? err : (err.value || JSON.stringify(err)))
  const d = r?.ResponseBase?.Data ?? r?.Data
  return d ? unb64(d) : ''
}
export const qeval = (net, expr, realm = net.realm) => abciQuery(net, 'vm/qeval', realm + '.' + expr)
export const qfile = (net, path = net.realm) => abciQuery(net, 'vm/qfile', path)

// Native balance: ABCI bank query. Returns ugnot as BigInt.
export async function ugnotBalance(net, addr) {
  const raw = await abciQuery(net, 'bank/balances/' + addr, '')
  const m = raw.match(/(\d+)ugnot/)
  return m ? BigInt(m[1]) : 0n
}

export { parseQevalString, parseQevalInt } from './qeval.js'

// Latest committed block height (BigInt). Views take it as asOfHeight so interest/price freshness are computed
// for "now" without the realm reading the chain height itself.
export async function latestHeight(net) {
  await assertRpcChain(net)
  const h = (await jsonrpc(net, 'status', {}))?.sync_info?.latest_block_height
  if (!/^\d+$/.test(String(h))) throw new Error('RPC did not report a block height')
  return BigInt(h)
}

// Transaction lookup (used to confirm inclusion). Tries base64 then hex hash encodings.
export async function getTx(net, hash) {
  await assertRpcChain(net)
  const raw = String(hash).replace(/^0x/i, '')
  let rpcHash = hash

  // Adena returns hexadecimal; the Gno RPC expects Base64.
  if (/^[0-9a-f]{64}$/i.test(raw)) {
    const bytes = raw.match(/.{2}/g).map(x => parseInt(x, 16))
    rpcHash = btoa(String.fromCharCode(...bytes))
  }

  try {
    return await jsonrpc(net, 'tx', { hash: rpcHash })
  } catch {
    return null
  }
}
export const txError = r => {
  const e = r?.tx_result?.ResponseBase?.Error ?? r?.tx_result?.Error
  return e ? (e.value || e['@type'] || JSON.stringify(e)) : null
}
