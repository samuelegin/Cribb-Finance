# BUILD_STATUS — Milestone 01

**Status: written, NOT verified in Gno. NOT approved.** Approval belongs to the
independent auditors after they review the source and real local output.

## Environment facts

| Item | Result |
|---|---|
| Go / Gno / gnokey in authoring environment | **Not available** (`go: not found`) |
| Network in authoring environment | Disabled; could not fetch the Gno toolchain or docs |
| `gno test` executed | **No** |
| Gno standard-library APIs verified against source | **No** — design instead avoids all imports in the package |
| Python 3 cross-check executed | Yes — `tools/crosscheck_output.txt` (algorithm mirror vs big integers) |

## Implemented (`types.go`, `math.go`)

- Constants from the spec plus: `VirtualShares`, `VirtualAssets`, `MaxUint64`,
  `BpsToWad`, `MaxBorrowRateBps`, `MaxReserveFactorBps`, `MaxCollateralDecimals`,
  `MaxAccrualBlocks`, `MaxAccrualChunks`, `MaxHealthFactor`.
- `RiskConfig`, `Market`, `Position`, `PriceObservation`, `LiquidationResult`;
  constant string `Error` type.
- `SafeAdd/SafeSub/SafeMul`, `MulDivDown/MulDivUp` (192-bit intermediates).
- `ValidateRiskConfig`, `CollateralUnit`.
- `AvailableLiquidity`, `Utilization`, `BorrowRateWad` (kinked).
- `AccrueInterest` (regression check, no-borrow fast path, zero-interest
  no-advance rule, chunking up to 20 years, conservation of interest).
- Share conversions with virtual offsets and deposit/withdraw/borrow/repay
  wrappers rejecting zero amounts and zero shares.
- `ValidatePrice` (zero, future, stale, height regression, jump).
- `CollateralValue`, `ValueToCollateralDown`, `HealthFactor`, `IsLiquidatable`,
  `MaxBorrowAssets`, `MaxAdditionalBorrow`.
- `MaxLiquidatableDebt` (close factor + dust rule), `CalcLiquidation`.

## Tests written (not run in Gno)

SafeArithmetic, MulDivRounding, MulDivMaxValues, MulDivDivisionByZero,
TripleProductPath, ValidateRiskConfig, AvailableLiquidity, Utilization,
BorrowRateKinked, AccrueNoBorrowsAndNoTime, AccrueHeightRegression,
AccrueKnownIntervals, AccrueMonotonicInTime, AccrueChunkedLongInterval,
AccrueTinyInterestDoesNotAdvanceHeight, AccrueInvalidConfigLeavesMarketUnchanged,
AccrueOverflowRejected, SharesEmptyMarket, SharesZeroMintRejected,
SharesOverflowRejected, DonationInflationAttack, RoundingDirections,
BorrowSharesAndDebt, ValidatePrice, CollateralValue, HealthFactorAndLiquidatable,
MaxBorrow, LiquidationPartial, LiquidationRejections,
LiquidationInsufficientCollateral, LiquidationDust, LiquidationBoundsInvariant.

Literal expected values were recomputed with Python big integers. Property
tests (rounding directions, liquidation bounds, interest conservation) check
invariants rather than literals.

## Not covered / gaps

- MulDivUp overflow exactly at the `MaxUint64` rounding boundary is not tested.
- No randomized/fuzz testing inside Gno.
- `gno test` compile errors are possible (see risks below).

## Known risks to check first when running locally

1. `gno 0.9` directive in `gno.mod` may not match the installed version.
2. `testing.T.Fatalf` with `%d`/`%s`, anonymous-struct slice literals, and
   struct `==`/`!=` comparison are assumed supported by Gno's test runtime.
3. Gas/time of the bit-by-bit 192-bit division in the Gno VM is unmeasured.

## Remaining (future milestones, not started)

Realm implementation, native GNOT handling, GRC20 integration, oracle design,
bad-debt handling, governance of market creation, frontend, deployment.
