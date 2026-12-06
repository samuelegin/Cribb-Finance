import { parseQevalString } from '../../frontend/src/lib/qeval.js'
import { parseMarketView, parseOracleView } from '../../frontend/src/lib/views.js'
import { Reject } from './gnoswap.js'

const sleep = ms => new Promise(r => setTimeout(r, ms))

/** Bounded retry for READS only. Transactions are never retried. */
export async function getJson(url, opts, { fetchFn = fetch, timeoutMs = 10000, retries = 2, backoffMs = 500 } = {}) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetchFn(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (e) {
      if (i >= retries) throw new Reject('FETCH_FAILED', e.name === 'TimeoutError' ? 'timeout' : e.message)
      await sleep(backoffMs * 2 ** i)
    }
  }
}

export function makeChain({ rpcUrl, realm, http }) {
  const rpc = async (method, params) => {
    const j = await getJson(rpcUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }, http)
    if (j.error || !j.result) throw new Reject('RPC_ERROR', j.error?.message || 'no result')
    return j.result
  }
  const qeval = async expr => {
    const r = (await rpc('abci_query', { path: 'vm/qeval', data: Buffer.from(`${realm}.${expr}`).toString('base64') })).response
    if (r?.ResponseBase?.Error || !r?.ResponseBase?.Data) throw new Reject('RPC_ERROR', `query failed: ${expr}`)
    return parseQevalString(Buffer.from(r.ResponseBase.Data, 'base64').toString('utf8'))
  }
  // qeval returns the string as a quoted literal; parseQevalString decodes it to the view's JSON text.
  return {
    async status() {
      const s = await rpc('status', {})
      return { chainId: s.node_info.network, height: BigInt(s.sync_info.latest_block_height), blockTime: Date.parse(s.sync_info.latest_block_time) }
    },
    market: async (id, h) => parseMarketView(await qeval(`MarketJSON(${id}, ${h})`)),
    oracle: async (id, h) => parseOracleView(await qeval(`OracleJSON(${id}, ${h})`)),
  }
}
