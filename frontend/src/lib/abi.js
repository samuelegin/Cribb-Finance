// ─────────────────────────────────────────────────────────────────────────────
// REALM ABI MAP — bound to the Stage B realm (r/g1faxqz…/cribb: actions.gno, market_args.gno, views.gno,
// render.gno). Every func name, argument order/kind and payable behaviour below is asserted against that source by
// tests/abi-vs-realm.test.mjs. MsgCall args are strings; uint64 -> decimal string, address -> bech32 string.
// Reads go through `vm/qeval`: `kinds` says how each argument is written in the expression (u64 numeric literal,
// addr/string quoted literal) — a quoted string is a type error for a uint64 parameter.
// ─────────────────────────────────────────────────────────────────────────────
import { parseRender } from './render.js'
import { parseQevalString, parseQevalInt } from './qeval.js'
import { parseMarketView, parsePositionView, parseOracleView } from './views.js'

export const MAX_U64 = 18446744073709551615n
export const MAX_I64 = 9223372036854775807n
const s = x => String(x)

export const ABI = {
  // ── reads (no `cur realm`, no coins) ──
  markets:      { func: 'Render',       kinds: ['string'], args: () => [''], parse: parseRender },            // legacy overview (Stage A compatible)
  marketCount:  { func: 'MarketCount',  kinds: [],         args: () => [],   parse: parseQevalInt },
  market:       { func: 'MarketJSON',   kinds: ['u64', 'u64'],         args: p => [p.marketId, p.asOf],         parse: raw => parseMarketView(parseQevalString(raw)) },
  position:     { func: 'PositionJSON', kinds: ['u64', 'addr', 'u64'], args: p => [p.marketId, p.user, p.asOf], parse: raw => parsePositionView(parseQevalString(raw)) },
  oracle:       { func: 'OracleJSON',   kinds: ['u64', 'u64'],         args: p => [p.marketId, p.asOf],         parse: raw => parseOracleView(parseQevalString(raw)) },
  realmAddress: { func: 'RealmAddress', kinds: [],         args: () => [],   parse: parseQevalString },
  previewSupply:   { func: 'PreviewSupplyShares',   kinds: ['u64', 'u64', 'u64'], args: p => [p.marketId, p.amount, p.asOf], parse: parseQevalInt },
  previewWithdraw: { func: 'PreviewWithdrawShares', kinds: ['u64', 'u64', 'u64'], args: p => [p.marketId, p.amount, p.asOf], parse: parseQevalInt },
  previewBorrow:   { func: 'PreviewBorrowShares',   kinds: ['u64', 'u64', 'u64'], args: p => [p.marketId, p.amount, p.asOf], parse: parseQevalInt },
  // ── writes (all `cur realm` crossing functions; payable ones require a direct user call) ──
  // CreateMarket(cur, path, cfg RiskConfig struct, quorum) cannot be reached from a MsgCall (the VM's
  // convertArgToGno rejects struct arguments). CreateMarketSimple takes the same fields as uint64s.
  createMarket: { func: 'CreateMarketSimple', args: p => [p.path, s(p.ltvBps), s(p.liqBps), s(p.bonusBps), s(p.baseBps), s(p.slopeLowBps), s(p.slopeHighBps), s(p.kinkBps),
                    s(p.reserveFactorBps), s(p.dec), s(p.maxPriceAgeBlocks), s(p.maxPriceJumpBps), s(p.minDebtUgnot), s(p.quorum)] },
  supply:             { func: 'Supply',             args: p => [s(p.marketId), s(p.minShares)],                   send: p => p.amount },   // payable
  withdraw:           { func: 'Withdraw',           args: p => [s(p.marketId), s(p.amount), s(p.maxShares)] },
  depositCollateral:  { func: 'DepositCollateral',  args: p => [s(p.marketId), s(p.amount)] },
  withdrawCollateral: { func: 'WithdrawCollateral', args: p => [s(p.marketId), s(p.amount)] },
  borrow:             { func: 'Borrow',             args: p => [s(p.marketId), s(p.amount), s(p.maxDebtShares)] },
  repay:              { func: 'Repay',              args: p => [s(p.marketId)],                                    send: p => p.amount },   // payable; excess refunded
  liquidate:          { func: 'Liquidate',          args: p => [s(p.marketId), p.borrower, s(p.minCollateralOut)], send: p => p.amount }, // payable, permissionless
}

// Remaining, EXACT gaps. (Stage A's G1–G5 are closed by Stage B: getters, CreateMarketSimple, GRC20 adapter.)
export const GAPS = {
  liquidationGuard: 'The realm has no view that previews a liquidation (collateral seized for a given repay), so minCollateralOut cannot be computed client-side and is sent as 0 after the user acknowledges it. The realm still enforces health, close factor and solvency.',
  grc20Convention: 'Approve and balance reads call the collateral token realm\'s own Approve(spender, amount) / BalanceOf(owner) entry points (the upstream foo20 convention). GRC20 has no registry-level approve for users, and a token realm that names or shapes these differently cannot be approved from this app.',
}

// GRC20 token-realm convention (NOT part of the Cribb realm). Verified against the upstream foo20 realm source and the
// test fixture realm only; see GAPS.grc20Convention. amount is int64 in Gno.
export const GRC20 = {
  approve: { func: 'Approve', args: ({ spender, amount }) => {
    const a = BigInt(amount); if (a < 0n || a > MAX_I64) throw new Error('Amount exceeds the int64 range of GRC20')
    return [spender, a.toString()] } },
  balanceOf: { func: 'BalanceOf', kinds: ['addr'], args: a => [a], parse: parseQevalInt },
}
// Registry key "gno.land/r/<path>.<SYMBOL>" -> the token realm's package path.
export const tokenRealmPath = key => key.slice(0, key.lastIndexOf('.'))

// Mirrors validTokenKey in grc20_adapter.gno (same good/bad table is tested on both sides).
export function validTokenKey(k) {
  const P = 'gno.land/r/'
  if (typeof k !== 'string' || k.length <= P.length || k.length > 256 || !k.startsWith(P)) return false
  if (!/^[A-Za-z0-9_\-/.]+$/.test(k)) return false
  const ls = k.lastIndexOf('/'), ld = k.lastIndexOf('.')
  return ld > ls + 1 && ld < k.length - 1
}
