// Contract adapter. Everything here goes through ABI; if an entry is unmapped it reports "unavailable"
// instead of producing data. There is no sample data anywhere in this module.
import { ABI, GRC20, tokenRealmPath } from './abi.js'
import { fmtArg } from './qeval.js'
import { qeval, qfile, ugnotBalance, latestHeight } from './rpc.js'
import { deriveRealmAddress } from './realmAddress.js'
import { sendCall } from './adena.js'
import { toUi, symbolOf } from './views.js'

export class Unavailable extends Error {}
const GAP_MSG = { createMarket: 'The realm does not export CreateMarketSimple.' }
const need = k => { if (!ABI[k]) throw new Unavailable(GAP_MSG[k] || `The realm exports no function for “${k}”.`); return ABI[k] }

// Every function below takes the network it must act on as its FIRST argument. There is no default network here.
export async function realmStatus(net) {
  try { await qfile(net, net.realm); return { deployed: true } }
  catch (e) { return { deployed: false, error: e.message } }
}

export const exprFor = (a, params) => `${a.func}(${(a.kinds || []).map((k, i) => fmtArg(k, a.args(params)[i])).join(',')})`
async function read(net, k, params) {
  const a = need(k)
  return a.parse(await qeval(net, exprFor(a, params), net.realm))
}

// Markets: MarketCount + MarketJSON per id (full config, totals, oracle). An older realm build has neither, so it falls
// back to the Render() overview whose fields are a strict subset.
export async function fetchMarkets(net) {
  let count
  try { count = Number(await read(net, 'marketCount', {})) } catch { count = null }
  if (count == null) {
    const { markets } = await read(net, 'markets')
    return markets.map(m => ({ ...m, sym: symbolOf(m.path) }))
  }
  const asOf = await latestHeight(net)
  const out = []
  for (let id = 1; id <= count; id++) out.push(toUi(await read(net, 'market', { marketId: id, asOf })))
  return out
}
export async function fetchPosition(net, marketId, user) {
  return read(net, 'position', { marketId, user, asOf: await latestHeight(net) })
}
export async function fetchOracle(net, marketId) { return read(net, 'oracle', { marketId, asOf: await latestHeight(net) }) }
export async function fetchRealmAddress(net) { return read(net, 'realmAddress', {}) }
// The address a user will be asked to approve a token transfer to. Taken from the deployed realm itself and required to
// agree with the address derived from the realm path and with the configured address (if one is configured); any
// disagreement throws, so an approval can never be built against a stale or wrong address.
export async function verifiedRealmAddress(net) {
  const onchain = await fetchRealmAddress(net)
  const derived = await deriveRealmAddress(net.realm)
  if (onchain !== derived) throw new Error(`${net.name}: the realm reports address ${onchain}, but its path derives ${derived}. Refusing to use it.`)
  if (net.realmAddr && net.realmAddr !== onchain) throw new Error(`${net.name}: configured realm address ${net.realmAddr} differs from the deployed realm's ${onchain}. Refusing to use it.`)
  return onchain
}
export async function fetchTotals(net) {
  const ms = await fetchMarkets(net)
  return {
    supplied: ms.reduce((a, m) => a + m.totalSupplyAssets, 0n),
    borrowed: ms.reduce((a, m) => a + m.totalBorrowAssets, 0n),
    available: ms.reduce((a, m) => a + (m.totalSupplyAssets > m.totalBorrowAssets ? m.totalSupplyAssets - m.totalBorrowAssets : 0n), 0n),
    markets: ms.length,
  }
}
// Share previews for the slippage guards (exact numbers the entry point will use at that height).
export async function previewShares(net, kind, marketId, amount) {
  const key = { supply: 'previewSupply', withdraw: 'previewWithdraw', borrow: 'previewBorrow' }[kind]
  if (!key) throw new Error('Unknown preview ' + kind)
  return read(net, key, { marketId, amount, asOf: await latestHeight(net) })
}
export const nativeBalance = ugnotBalance

export async function tokenBalance(net, tokenKey, address) {
  return GRC20.balanceOf.parse(await qeval(net, `${GRC20.balanceOf.func}(${fmtArg('addr', address)})`, tokenRealmPath(tokenKey)))
}

export function capabilities() {
  return Object.fromEntries(Object.keys(ABI).map(x => [x, !!ABI[x]]))
}

export function writeTx(net, k, params, onState) {
  const a = need(k)
  return sendCall({ net, pkg: net.realm, func: a.func, args: a.args(params), send: a.send ? a.send(params) : 0n }, onState)
}
// Allowance is granted on the TOKEN realm to the Cribb realm address (grc20reg.TransferFrom spends as the calling realm).
export async function approveCollateral(net, tokenKey, spender, amount, onState) {
  return sendCall({ net, pkg: tokenRealmPath(tokenKey), func: GRC20.approve.func, args: GRC20.approve.args({ spender, amount }) }, onState)
}
