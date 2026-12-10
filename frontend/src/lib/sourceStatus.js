// Two different questions, never merged into one badge:
//   1. ON-CHAIN: does the realm itself consider the market's oracle price usable right now? (authoritative)
//   2. SOURCE:   did the off-chain updater's latest check of its price source pass? (only known if the updater
//                published a report; today no producer exists, so this is normally "not reported")
// Source health is only ever shown as healthy/failed when a fresh, well-formed report says so.
import { oracleStatus } from './oracleStatus.js'

export const REFERENCE_DISCLOSURE = 'Mainnet reference price \u2014 not Onyx-native market pricing.'
export const REFERENCE_DETAIL = 'Applies to prices posted by the automated updater, which reads GnoSwap mainnet TWAP data. Prices from other reporters may come from other sources. This app cannot verify the source of any on-chain price.'
export const MAX_REPORT_AGE_MS = 20 * 60 * 1000

const ONCHAIN = {
  Healthy: ['On-chain oracle usable', 'Usable'],
  Stale: ['Stale on-chain oracle', 'Stale'],
  Tripped: ['Tripped oracle', 'Tripped'],
  Unavailable: ['No usable on-chain price', 'No price'],
  Unchecked: ['On-chain status not checked', 'Unchecked'],
}
export const onChainLabel = (m, short = false) => ONCHAIN[oracleStatus(m)][short ? 1 : 0]

const STATES = new Set(['healthy', 'source_unavailable', 'insufficient_liquidity'])

/** report: parsed JSON {version:1, markets:{"<id>":{state, checkedAt, source}}} or anything else (-> not reported). */
export function sourceStatus(report, marketId, nowMs = Date.now()) {
  const e = report && report.version === 1 && report.markets && typeof report.markets === 'object' ? report.markets[String(marketId)] : undefined
  if (!e || typeof e !== 'object' || !STATES.has(e.state)) return { state: 'not_reported', label: 'Updater source status: not reported (unverified)' }
  const t = Date.parse(e.checkedAt)
  if (Number.isNaN(t) || t > nowMs + 60000) return { state: 'not_reported', label: 'Updater source status: not reported (unverified)' }
  if (nowMs - t > MAX_REPORT_AGE_MS) return { state: 'report_stale', label: 'Updater source status: last report is out of date (unverified)', checkedAt: e.checkedAt }
  const LABEL = { healthy: 'Updater source healthy', source_unavailable: 'Source unavailable', insufficient_liquidity: 'Insufficient liquidity at source' }
  return { state: e.state, label: LABEL[e.state], checkedAt: e.checkedAt }
}

/** Why an action is blocked, or null. Source health never blocks anything; only the realm's own price gate does.
 *  The realm requires a usable on-chain price for exactly three actions: Borrow, WithdrawCollateral and Liquidate
 *  (engine.gno: each calls oraclePrice before changing state and reverts without one). Repay, Supply, Withdraw
 *  and DepositCollateral never need a price and are never blocked here.
 *  Borrow stays strict (blocked unless the realm reported the price usable). WithdrawCollateral and Liquidate are
 *  blocked only when the price is KNOWN to be unusable, so an unchecked status never blocks an exit.
 *  Contract rule (engine.gno withdrawCollateral): a position with NO debt needs no price, so hasDebt === false
 *  never blocks a collateral withdrawal. hasDebt is true/false when the position view reported borrow shares,
 *  and null/undefined when unknown (then the price rule above applies). */
const PRICE_GATED = { borrow: 'Borrowing', withdrawCollateral: 'Collateral withdrawal', liquidate: 'Liquidation' }
export function oracleActionBlock(writeKey, m, hasDebt = null) {
  const what = PRICE_GATED[writeKey]
  if (!what) return null
  if (writeKey === 'withdrawCollateral' && hasDebt === false) return null
  const blocked = writeKey === 'borrow' ? m.oracleUsable !== true : (m.oracleUsable === false || m.tripped === true || m.hasPrice === false)
  return blocked ? `${what} blocked: oracle ${oracleStatus(m).toLowerCase()}` : null
}
