import { RPC, REALM } from './config.js'

let id = 0
async function jsonrpc(method, params) {
  if (!RPC) throw new Error('RPC endpoint not configured')
  const res = await fetch(RPC, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) })
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`)
  const j = await res.json()
  if (j.error) throw new Error(j.error.message || j.error.data || 'RPC error')
  return j.result
}
const b64 = s => btoa(unescape(encodeURIComponent(s)))
const unb64 = s => decodeURIComponent(escape(atob(s)))

export async function abciQuery(path, data) {
  const r = (await jsonrpc('abci_query', { path, data: b64(data) })).response
  const err = r?.ResponseBase?.Error ?? r?.Error
  if (err) throw new Error(typeof err === 'string' ? err : (err.value || JSON.stringify(err)))
  const d = r?.ResponseBase?.Data ?? r?.Data
  return d ? unb64(d) : ''
}
export const networkId = async () => (await jsonrpc('status', {}))?.node_info?.network
export const qeval = (expr, realm = REALM) => abciQuery('vm/qeval', realm + '.' + expr)
export const qfile = (path = REALM) => abciQuery('vm/qfile', path)

// Native balance: ABCI bank query. Returns ugnot as BigInt.
export async function ugnotBalance(addr) {
  const raw = await abciQuery('bank/balances/' + addr, '')
  const m = raw.match(/(\d+)ugnot/)
  return m ? BigInt(m[1]) : 0n
}

export { parseQevalString, parseQevalInt } from './qeval.js'

// Latest committed block height (BigInt). Views take it as asOfHeight so interest/price freshness are computed
// for "now" without the realm reading the chain height itself.
export async function latestHeight() {
  const h = (await jsonrpc('status', {}))?.sync_info?.latest_block_height
  if (!/^\d+$/.test(String(h))) throw new Error('RPC did not report a block height')
  return BigInt(h)
}

// Transaction lookup (used to confirm inclusion). Tries base64 then hex hash encodings.
export async function getTx(hash) {
  const raw = String(hash).replace(/^0x/i, '')
  let rpcHash = hash

  // Adena returns hexadecimal; the Gno RPC expects Base64.
  if (/^[0-9a-f]{64}$/i.test(raw)) {
    const bytes = raw.match(/.{2}/g).map(x => parseInt(x, 16))
    rpcHash = btoa(String.fromCharCode(...bytes))
  }

  try {
    return await jsonrpc('tx', { hash: rpcHash })
  } catch {
    return null
  }
}
export const txError = r => {
  const e = r?.tx_result?.ResponseBase?.Error ?? r?.tx_result?.Error
  return e ? (e.value || e['@type'] || JSON.stringify(e)) : null
}
