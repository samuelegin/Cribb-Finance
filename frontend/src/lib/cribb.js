// Contract adapter. Everything here goes through ABI; if an entry is unmapped it reports "unavailable"
// instead of producing data. There is no sample data anywhere in this module.
import { REALM } from './config.js'
import { ABI, GRC20, tokenRealmPath } from './abi.js'
import { fmtArg } from './qeval.js'
import { qeval, qfile, ugnotBalance, latestHeight } from './rpc.js'
import { sendCall } from './adena.js'
import { toUi, symbolOf } from './views.js'

export class Unavailable extends Error {}
const GAP_MSG = { createMarket: 'The realm does not export CreateMarketSimple.' }
const need = k => { if (!ABI[k]) throw new Unavailable(GAP_MSG[k] || `The realm exports no function for “${k}”.`); return ABI[k] }

export async function realmStatus() {
  try { await qfile(REALM); return { deployed: true } }
  catch (e) { return { deployed: false, error: e.message } }
}

export const exprFor = (a, params) => `${a.func}(${(a.kinds || []).map((k, i) => fmtArg(k, a.args(params)[i])).join(',')})`
async function read(k, params, realm) {
  const a = need(k)
  return a.parse(await qeval(exprFor(a, params), realm))
}

// Markets: MarketCount + MarketJSON per id (full config, totals, oracle). A Stage A realm has neither, so it falls
// back to the Render() overview whose fields are a strict subset.
export async function fetchMarkets() {
  let count
  try { count = Number(await read('marketCount', {})) } catch { count = null }
  if (count == null) {
    const { markets } = await read('markets')
    return markets.map(m => ({ ...m, sym: symbolOf(m.path) }))
  }
  const asOf = await latestHeight()
  const out = []
  for (let id = 1; id <= count; id++) out.push(toUi(await read('market', { marketId: id, asOf })))
  return out
}
export async function fetchPosition(marketId, user) {
  return read('position', { marketId, user, asOf: await latestHeight() })
}
export async function fetchOracle(marketId) { return read('oracle', { marketId, asOf: await latestHeight() }) }
export async function fetchRealmAddress() { return read('realmAddress', {}) }
export async function fetchTotals() {
  const ms = await fetchMarkets()
  return {
    supplied: ms.reduce((a, m) => a + m.totalSupplyAssets, 0n),
    borrowed: ms.reduce((a, m) => a + m.totalBorrowAssets, 0n),
    available: ms.reduce((a, m) => a + (m.totalSupplyAssets > m.totalBorrowAssets ? m.totalSupplyAssets - m.totalBorrowAssets : 0n), 0n),
    markets: ms.length,
  }
}
// Share previews for the slippage guards (exact numbers the entry point will use at that height).
export async function previewShares(kind, marketId, amount) {
  const key = { supply: 'previewSupply', withdraw: 'previewWithdraw', borrow: 'previewBorrow' }[kind]
  if (!key) throw new Error('Unknown preview ' + kind)
  return read(key, { marketId, amount, asOf: await latestHeight() })
}
export const nativeBalance = ugnotBalance

export async function tokenBalance(tokenKey, address) {
  return GRC20.balanceOf.parse(await qeval(`${GRC20.balanceOf.func}(${fmtArg('addr', address)})`, tokenRealmPath(tokenKey)))
}

export function capabilities() {
  return Object.fromEntries(Object.keys(ABI).map(x => [x, !!ABI[x]]))
}

export function writeTx(k, params, onState) {
  const a = need(k)
  return sendCall({ pkg: REALM, func: a.func, args: a.args(params), send: a.send ? a.send(params) : 0n }, onState)
}
// Allowance is granted on the TOKEN realm to the Cribb realm address (grc20reg.TransferFrom spends as the calling realm).
export async function approveCollateral(tokenKey, spender, amount, onState) {
  return sendCall({ pkg: tokenRealmPath(tokenKey), func: GRC20.approve.func, args: GRC20.approve.args({ spender, amount }) }, onState)
}
