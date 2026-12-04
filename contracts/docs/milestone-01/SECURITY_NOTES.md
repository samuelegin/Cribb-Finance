# SECURITY_NOTES — Milestone 01

This code is unaudited financial logic. Do not deploy it or treat it as safe.

## Assumptions

1. The realm will pass **internally tracked** totals, never raw balances.
2. The realm will call `AccrueInterest` before every state-changing action,
   and will check the returned error.
3. Block heights are monotonic and not attacker-controlled.
4. GRC20 amounts fit `uint64` (unverified; some Gno token APIs use `int64`).
5. The caller of `CalcLiquidation` supplies a price that passed `ValidatePrice`
   AND came from an authenticated source (no such source exists yet).

## Oracle — critical limitation

`ValidatePrice` rejects zero, future-dated, stale and large-jump prices. **That
does not prove a price is real.** An attacker who can submit prices can submit
a fresh, non-zero price; repeated steps of up to `MaxPriceJumpBps` walk the
price anywhere; there is no TWAP, no multi-source check, no signature check.
With no previous observation there is no jump reference at all, so **a market
creator's initial price is accepted on faith by this function and must never
be treated as trustworthy.** No oracle is implemented and none should be
presented as production-ready.

## Threats and how they are (or are not) addressed

| Threat | Status |
|---|---|
| Overflow / underflow | Checked arithmetic; 192-bit intermediates; every error path returns an error. |
| Division by zero | Rejected with `ErrDivisionByZero`. |
| Zero-share mint/burn | Rejected (`ErrZeroShares`). |
| Share inflation / donation | Virtual offsets make the attack **unprofitable** (test: attacker spends 1e12+1, recovers ≈5e11). **Not harmless**: in that scenario a 1-GNOT victim deposit still recovers only 0.5 GNOT. The realm needs a minimum-shares argument on deposits. Totals must be internal. |
| Lender yield exceeding debt | Interest is split exactly into lender + reserve parts equal to borrower growth. |
| Rounding grief (accrue every block) | Zero-interest accrual does not advance the height. |
| Height regression / absurd intervals | `ErrHeightRegression`; >20 years `ErrAccrualTooLong`; one-year chunks. |
| Over-liquidation | Bounded by close factor, debt, collateral; liquidator never pays more than seized value. |
| Liquidation leaving dust | Dust rule may exceed the close factor to clear sub-`MinDebtAssets` remainders. |
| Max LTV vs threshold | Separate fields; threshold strictly greater; threshold×(1+bonus) ≤ 1 enforced. |
| Cross-market contagion | Each function takes one `Market` by value. Isolation of real state depends on the future realm. |

## Known limitations / unresolved risks

1. **uint64 range.** Shares start at 1e6 per ugnot, so a supply market caps at
   about 1.8e13 ugnot (≈18.4M GNOT); beyond that deposits return `ErrOverflow`.
   18-decimal collateral caps at ≈18.4 tokens per position. Moving to wider
   integers is a design decision for the auditors.
2. **Virtual shares do not fully compensate** victims in extreme donations (above).
3. **Bad debt** is reported (`BadDebt`) but there is no socialization or
   reserve-coverage mechanism.
4. **Reserves** accumulate but nothing yet defines who may withdraw them.
5. **`BlocksPerYear`** is a constant (6,307,200 ⇒ ~5 s blocks); real block
   time may differ, so APR is only nominal.
6. **Composite rounding**: liquidation chains two floors (bonus, then
   value→collateral). Result is ≤ the exact value, bounded by ~1 collateral
   unit; documented, not proven optimal.
7. **Interest model**: simple interest within a step; per-block rate is
   floored from the annual rate (relative error ≤ ~6e-8 at 1 bp).
8. **Fail-closed on overflow**: absurdly large collateral values return
   `ErrOverflow` from `CollateralValue`; liquidation of such positions would
   be blocked (values exceed total GNOT supply, so considered unreachable).
9. **Division cost**: bit-by-bit 192-bit division is simple to audit but slow;
   gas unmeasured.
10. **Same-height prices** are allowed; multiple updates can compound within a
    block range up to the jump limit each.
11. **Toolchain risk**: compile/behaviour in Gno is unverified (see BUILD_STATUS).
12. **Min debt / thresholds** are per-market creator inputs; permissionless
    market creation lets creators choose risky but valid parameters. Lenders
    to a market accept that market's risk.
