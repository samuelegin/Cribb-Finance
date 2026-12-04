# M03 Integration Report (v2 — corrected)

> **HISTORICAL — M03 v2 integration report**, kept unchanged as a record of the state before Stage B. Its statements about the missing adapter, getters and `CreateMarket` wrapper describe that earlier drop; see `STAGE_B_REPORT.md` for the current state.


## Correction
My previous report said the realm does not exist. That was wrong for the actual contract: I had inspected `cribb-finance-milestone-01-verified.zip`, which is the pure package only. The realm is in `cribb-finance-stage-a-final-v3.zip` (`r/g1faxqz…/cribb`: actions, engine, oracle, storage, tokens, render, cribb, plus tests). This report is against that archive. The previous "BLOCKED because no realm" findings are withdrawn; the real blockers are below.

## Contract archive (preserved, unmodified)
`contracts/` is the Stage A archive byte-for-byte; `python tools/verify_manifest.py` → `manifest: OK (55 files listed, 55 present)`. I could not run `gno test` here (no Go/Gno toolchain); the 32/43 pass counts and mutation results are your Windows run, not mine.

## Actual realm API (from actions.gno / render.gno)
Crossing writes (`cur realm` first arg): `Supply(marketID, minShares)` payable · `Withdraw(marketID, assets, maxShares)` · `DepositCollateral(marketID, amount)` · `WithdrawCollateral(marketID, amount)` · `Borrow(marketID, amount, maxDebtShares)` · `Repay(marketID)` payable · `Liquidate(marketID, borrower, minCollateralOut)` payable, permissionless · `CreateMarket(path, cfg RiskConfig, minOracleQuorum)` · `SubmitPrice` (reporters) · admin: `AddReporter`, `RemoveReporter`, `PauseMarket`, `UnpauseMarket`, `RecoverOracle`, `ProposeAdmin`, `AcceptAdmin`. Payable calls require a direct user call (`IsUserCall`), which Adena `MsgCall` is. Only read: `Render(path string) string`.

## Frontend ↔ realm map
| UI action | Realm function | Status |
|---|---|---|
| Markets list, supplied/borrowed, available liquidity, flags | `Render("")` parsed | **Live** (parser tested against render.gno's exact format) |
| Supply / Withdraw GNOT | `Supply` / `Withdraw` | **Wired** (names/args/payability asserted vs source) |
| Borrow / Repay | `Borrow` / `Repay` | **Wired** |
| Collateral deposit / withdraw | `DepositCollateral` / `WithdrawCollateral` | Wired, but **reverts on Stage A** (G5); Approve unmapped (G6) |
| Liquidate (new tab; borrower address + attached GNOT) | `Liquidate` | Wired, **reverts on Stage A** (G5) |
| Create market | `CreateMarket` | **Not callable**: struct argument (G4) + G5 |
| Position, health factor, liquidation status | none | **Missing getter** (G1) |
| LTV/thresholds, rates, price, decimals, shares | none | **Missing getter** (G2) |
| Token balances (GRC20) | none fixed | **Unmapped** (G6); native GNOT balance is live |

Details and evidence: `docs/REALM_GAPS.md`.

## Frontend changes this round
`abi.js` bound to the real names; `render.js` strict parser; `errors.js` shows the realm's `cribb:` panic text with hints; Vault shows real market totals and flags, "—" with the reason where data is not exported; new Liquidate tab; Create form gains the four required `RiskConfig` fields the old form lacked (reserve factor, max price age, max price jump, min debt) with validation mirroring `ValidateRiskConfig`; fabricated oracle label removed (derived from realm flags); landing metrics derive from `Render` ("Total deposits" stays "—": needs a price). Earlier work kept: Adena/network/RPC/tx-confirmation layers, mock removal.

## Evidence
`npm run build` OK. `npm test`: 24/24 — helpers, wallet error paths, Render parser, error extraction, argument encoding, and ABI-vs-realm-source (every mapped function exists, is crossing, has the same argument count and payable flag; the export list equals the expected set so new/removed exports fail the test). **Not tested:** anything on a live Adena or Onyx node; Adena's return shapes, the `tx` RPC lookup and `vm/qeval` output quoting are from documentation.

## Remaining blockers (exact)
1. **G5 — Stage B GRC20 adapter.** On a Stage A deployment no market can be created, so the app will show "No markets on-chain yet"; combined testing of collateral/borrow/liquidation needs Stage B (or a deployment with a test resolver, which would be a contract change I did not make).
2. **G1/G2 — read getters** for positions, config, price, shares; until then health factor, rates, LTV, slippage guards and "repay full" are unavailable by design.
3. **G4 — CreateMarket argument encoding** (primitive-argument entry point or confirm the VM accepts struct args).
4. Supply/Withdraw/Borrow/Repay can be exercised only once a market exists (needs 1) and, for Borrow, a reporter-submitted price (`SubmitPrice` is admin/reporter tooling, no UI).
5. Onyx chain id and RPC URL must be provided (`.env`).

## Risks I want you to know about
- Slippage guards are sent as `0`/max-uint64 after a user acknowledgement because share totals are not exported — a deliberate, visible weakening of client-side protection, not of the realm's checks.
- Collateral amounts are entered in base units because decimals are not exported; a wrong magnitude is the user's to catch.
- `Render` parsing is tied to its current text format; format drift makes the app show an error rather than guess.
