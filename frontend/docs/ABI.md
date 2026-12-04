# Cribb Stage B ABI (frontend contract)

Conventions: JSON views return one string; **every uint64 is a quoted decimal string** (parse as BigInt); `null` = unknown (e.g. no usable price, or `asOfHeight` = 0). `asOfHeight` is the latest block height supplied by the caller (RPC `status`); views never read the chain height. In a `vm/qeval` expression uint64 arguments are numeric literals, address/string arguments are quoted: `PositionJSON(1,"g1…",12345)`.

| Function | Args | Returns |
|---|---|---|
| `MarketCount()` | – | uint64 |
| `MarketJSON(id, asOf)` | u64, u64 | market: `id, tokenPath, creator, createdHeight, paused, config{12 fields}, asOfHeight, accrued, lastAccrualHeight, totalSupplyAssets/Shares, totalBorrowAssets/Shares, totalReserves, cash, availableLiquidity, totalCollateral, badDebtAssets, reserveAbsorbed, utilizationWad, borrowRateWad, oracle{hasPrice, price, priceHeight, tripped, minQuorum, registeredReporters, freshReporters, usable, unusableReason}` |
| `PositionJSON(id, user, asOf)` | u64, address, u64 | `supplyShares, supplyAssets, borrowShares, debtAssets, collateral, priceUsable, collateralValue, maxAdditionalBorrow, healthFactorWad, liquidatable, liquidationMaxRepay` (price-dependent fields null unless `priceUsable`) |
| `OracleJSON(id, asOf)` | u64, u64 | per-reporter `price, height, fresh` |
| `PreviewSupplyShares / PreviewWithdrawShares / PreviewBorrowShares(id, assets, asOf)` | u64×3 | uint64 shares the entry point would use at that height |
| `RealmAddress()` | – | the address that must be approved on the token realm |
| `CreateMarketSimple(key, ltvBps, liqThresholdBps, liqBonusBps, baseRateBps, slopeLowBps, slopeHighBps, kinkBps, reserveFactorBps, collateralDecimals, maxPriceAgeBlocks, maxPriceJumpBps, minDebtAssets, minOracleQuorum)` | string + 13×uint64 | market id. `key` = GRC20 registry key `gno.land/r/<path>.<SYMBOL>` |
| `Supply, Withdraw, DepositCollateral, WithdrawCollateral, Borrow, Repay, Liquidate` | unchanged from Stage A | – |

Collateral deposit flow: (1) on the **token realm** call `Approve(<RealmAddress()>, amount)`; (2) call `DepositCollateral(marketId, amount)`. A failed transfer surfaces as `cribb: token transfer failed`.
