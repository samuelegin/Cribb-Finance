# 07 — Smart Contract Reference

This reference is written from the Cribb realm and pure-package source. Function names, argument lists, access rules and error messages are quoted from that source. Where something could not be verified from source alone, this page says so.

## 7.1 Contract Deployment Information

Cribb Finance is deployed on the Gno.land Onyx testnet.

| Property | Value |
|---|---|
| Network | Gno.land Onyx Testnet |
| Chain ID | `onyx-1` |
| RPC endpoint | `https://rpc.onyx.testnets.gno.land:443` |
| Realm path | `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |
| Realm address | `g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2` |
| Pure package | `gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |

The realm exposes `RealmAddress()`, which returns the realm's own address. Use it, rather than a hand-copied value, whenever you grant a token allowance to the realm.

The namespace `g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm` is the namespace owner's address. It is also the initial protocol administrator (see Access Control).

**Network warning:** These deployment details refer to the Onyx testnet. They should not be interpreted as mainnet deployment information.

## 7.2 Pure Package Reference

**Package path:**

`gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

The pure package holds the types and arithmetic the realm relies on. It keeps no market balances or positions of its own.

It defines:

- `RiskConfig`, the market configuration struct, and `ValidateRiskConfig`, which enforces its limits.
- `Market`, the accounting totals for one market (supply and borrow assets and shares, reserves, last accrual height).
- `PriceObservation` and `ValidatePrice`, used by the oracle.
- Interest and utilization functions such as `AccrueInterest`, `Utilization` and `BorrowRateWad`.
- Share conversion functions such as `SharesForSupplyDeposit`, `SharesForSupplyWithdraw`, `SharesForBorrow` and `SharesForRepay`.
- Position and liquidation functions such as `HealthFactor`, `IsLiquidatable`, `MaxBorrowAssets`, `MaxAdditionalBorrow`, `CollateralValue`, `MaxLiquidatableDebt` and `CalcLiquidation`.
- Overflow-checked helpers such as `SafeAdd`.

### Fixed-point scales

| Constant | Value | Used for |
|---|---|---|
| `BpsScale` | 10,000 | 100% in basis points (LTV, thresholds, bonus, rates, reserve factor, kink, price jump) |
| `WadScale` | 10^18 | 1.0 in 18-decimal fixed point (utilization, borrow rate, health factor) |
| `PriceScale` | 1,000,000 | Fixed-point scale of an oracle price |

Native amounts are in `ugnot` (1 GNOT = 1,000,000 ugnot). A price is the value of one whole collateral token in ugnot, multiplied by `PriceScale`. For example, a token worth 2 GNOT has a price of 2,000,000,000,000.

### Risk configuration limits

`ValidateRiskConfig` rejects a configuration unless all of the following hold:

| Field | Requirement | Error |
|---|---|---|
| `LtvBps` | 1 to 8,500 | `cribb: invalid LTV` |
| `LiquidationThresholdBps` | Greater than `LtvBps` and at most 10,000 | `cribb: invalid liquidation threshold` |
| `LiquidationBonusBps` | 1 to 1,500 | `cribb: invalid liquidation bonus` |
| Threshold and bonus together | `threshold × (10,000 + bonus)` must not exceed 10,000² | `cribb: threshold plus bonus leaves no collateral cover` |
| `KinkBps` | Greater than 0 and below 10,000 | `cribb: invalid kink` |
| `BaseRateBps`, `SlopeLowBps`, `SlopeHighBps` | Each at most 100,000, and their sum at most 100,000 | `cribb: invalid rate parameters` |
| `ReserveFactorBps` | At most 5,000 | `cribb: invalid reserve factor` |
| `CollateralDecimals` | At most 18 | `cribb: invalid collateral decimals` |
| `MaxPriceAgeBlocks` | Greater than 0 | `cribb: invalid oracle parameters` |
| `MaxPriceJumpBps` | 1 to 10,000 | `cribb: invalid oracle parameters` |
| `MinDebtAssets` | Greater than 0 | `cribb: invalid minimum debt` |

## 7.3 Realm Reference

**Realm path:**

`gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

The realm holds all live state and is the only contract that moves funds.

- **Native funds:** GNOT is held and paid out by the realm through `chain/banker`, in the `ugnot` denomination only.
- **Collateral:** GRC20 collateral is moved through the Onyx GRC20 registry (`gno.land/r/nt/grc20reg/v0`).
- **Failures:** every state-changing entry point panics on any error. The VM then reverts the whole transaction, including any attached coins.
- **Reentrancy:** each state-changing operation takes a reentrancy lock (`cribb: reentrant call` if it is already held).
- **Accounting checks:** after every change the realm re-checks its accounting invariants and that its native and token balances back the accounted cash and collateral.

## 7.4 Public Functions and Methods

These are the exported functions of the realm. Every one takes the realm capability `cur realm` as its first parameter. The runtime supplies it, so callers never pass it as an argument.

All amounts are `uint64`. Cash amounts are in `ugnot`. Collateral amounts are in the token's base units.

| Function | Who may call | Coins |
|---|---|---|
| `CreateMarketSimple(...)` | Anyone | None |
| `CreateMarket(...)` | Other realms only (struct argument) | None |
| `Supply(marketID, minShares)` | Anyone, direct user call | Exactly one `ugnot` coin |
| `Withdraw(marketID, assets, maxShares)` | Anyone with a supply position | None |
| `DepositCollateral(marketID, amount)` | Anyone | None |
| `WithdrawCollateral(marketID, amount)` | Anyone with a collateral position | None |
| `Borrow(marketID, amount, maxDebtShares)` | Anyone with collateral | None |
| `Repay(marketID)` | Anyone, direct user call | Exactly one `ugnot` coin |
| `Liquidate(marketID, borrower, minCollateralOut)` | Anyone, direct user call | Exactly one `ugnot` coin |
| `SubmitPrice(marketID, price)` | Registered reporters only | None |
| `AddReporter(reporter)` | Administrator | None |
| `RemoveReporter(reporter)` | Administrator | None |
| `PauseMarket(marketID)` | Administrator | None |
| `UnpauseMarket(marketID)` | Administrator | None |
| `RecoverOracle(marketID)` | Administrator | None |
| `ProposeAdmin(next)` | Administrator | None |
| `AcceptAdmin()` | Pending administrator | None |

Read-only functions are listed under Read-Only Queries.

The engine behind these functions (`createMarket`, `supply`, `withdraw`, `depositCollateral`, `withdrawCollateral`, `borrow`, `repay`, `liquidate`, `setPaused` and others) is unexported. It takes an internal `Env` value and cannot be called from outside the realm. Integrate only against the exported functions above.

## 7.5 Market Operations

### `CreateMarketSimple`

`CreateMarketSimple(cur realm, collateralTokenKey string, ...13 × uint64) uint64`

| Position | Argument | Type | Meaning |
|---|---|---|---|
| 1 | `collateralTokenKey` | string | GRC20 registry key of the collateral token |
| 2 | `ltvBps` | uint64 | Loan-to-value, in basis points |
| 3 | `liquidationThresholdBps` | uint64 | Liquidation threshold, in basis points |
| 4 | `liquidationBonusBps` | uint64 | Liquidation bonus, in basis points |
| 5 | `baseRateBps` | uint64 | Base borrow rate |
| 6 | `slopeLowBps` | uint64 | Rate slope below the kink |
| 7 | `slopeHighBps` | uint64 | Rate slope above the kink |
| 8 | `kinkBps` | uint64 | Utilization kink |
| 9 | `reserveFactorBps` | uint64 | Share of interest sent to reserves |
| 10 | `collateralDecimals` | uint64 | Collateral token decimals |
| 11 | `maxPriceAgeBlocks` | uint64 | Maximum oracle price age, in blocks |
| 12 | `maxPriceJumpBps` | uint64 | Maximum price jump, in basis points |
| 13 | `minDebtAssets` | uint64 | Minimum debt, in ugnot |
| 14 | `minOracleQuorum` | uint64 | Minimum number of fresh reporter observations |

This is the entry point for wallets. It takes one string and thirteen `uint64` values, and returns the new market ID as a `uint64`.

- **Why a separate function exists:** the Gno VM converts transaction arguments only from primitive, array and slice types, so a struct argument cannot be sent from a wallet. `CreateMarketSimple` takes the `RiskConfig` fields as separate arguments, builds the struct, and runs the same guarded path as `CreateMarket`.
- **Decimals check:** `collateralDecimals` is range-checked (at most 18) before it is narrowed to `uint8`, so a value such as 262 cannot wrap around to 6.
- **Collateral key:** `collateralTokenKey` is a GRC20 registry key in the form `gno.land/r/<path>.<SYMBOL>`. A key that does not match this shape fails with `cribb: invalid GRC20 registry key (expected gno.land/r/<path>.<SYMBOL>)`.

The realm rejects the call if:

- The configuration fails `ValidateRiskConfig` (see Pure Package Reference).
- `minOracleQuorum` is 0 or greater than 32 (`cribb: invalid oracle quorum`).
- The token is not in the registry (`cribb: collateral token not registered`).
- The token's decimals differ from `collateralDecimals` (`cribb: token decimals do not match market config`).
- A market for this collateral token already exists (`cribb: a market for this collateral token already exists`). The realm allows one market per collateral token key.

Market creation attaches no coins and supplies no liquidity. IDs are assigned in sequence. After creation, an oracle price must be reported before anyone can borrow.

### `CreateMarket`

`CreateMarket(cur realm, collateralTokenPath string, cfg pcribb.RiskConfig, minOracleQuorum uint64) uint64`

This has the same behaviour as `CreateMarketSimple` but takes a `RiskConfig` struct, so it cannot be reached from a wallet transaction. It remains available to other realms.

## 7.6 Supply and Withdrawal Operations

### `Supply`

`Supply(cur realm, marketID uint64, minShares uint64) uint64`

Deposits the attached `ugnot` as lender liquidity and returns the supply shares minted.

- **Payment:** attach exactly one coin, in `ugnot`, with a positive amount.
- **Caller:** it must be a direct user call (`maketx call`). A call routed through another realm, or through `maketx run`, is rejected. This protects the payment accounting: the amount the VM reports as attached to the original transaction is only trustworthy when the user called the realm directly.
- **Slippage:** the call fails with `cribb: slippage limit violated` if fewer than `minShares` would be minted. Use `PreviewSupplyShares` to choose this value.
- **Blocked when:** the market is paused (`cribb: market is paused`), or carries unabsorbed bad debt (`cribb: market carries unabsorbed bad debt`).

### `Withdraw`

`Withdraw(cur realm, marketID uint64, assets uint64, maxShares uint64) uint64`

Withdraws `assets` ugnot from the caller's supply position, burns supply shares, and returns the shares burned.

- **Payment:** it accepts no coins.
- **Slippage:** it fails with `cribb: slippage limit violated` if more than `maxShares` would be burned. Use `PreviewWithdrawShares`.
- **Liquidity:** it fails with `cribb: insufficient market liquidity` if `assets` exceeds the market's available liquidity or cash, and with `cribb: insufficient shares` if the caller does not hold enough shares.
- **Availability:** supplier withdrawals are not blocked by a pause.

## 7.7 Collateral Operations

### Approving collateral

Collateral deposits are pulled from the user by the realm. Before calling `DepositCollateral`, approve the realm as spender on the token's own realm: call `Approve(<RealmAddress()>, amount)` there. The allowance must be granted to the realm address.

This assumes the token realm exposes `Approve(spender, amount)`. A token whose realm uses different names cannot be approved from the Cribb application.

### `DepositCollateral`

`DepositCollateral(cur realm, marketID uint64, amount uint64)`

Moves `amount` collateral base units from the caller to the realm and credits the caller's position.

- **Checks:** it accepts no coins, and fails if the market is paused or carries bad debt.
- **Balance and allowance:** a shortfall fails with `cribb: token balance of the account is too small` or `cribb: token allowance granted to the Cribb realm is too small`.
- **Transfer delta:** the realm compares its token balance before and after the transfer. If the balance did not rise by exactly `amount`, the call fails with `cribb: token balance change does not equal requested amount`. Fee-on-transfer, rebasing and misreporting tokens are therefore rejected.

### `WithdrawCollateral`

`WithdrawCollateral(cur realm, marketID uint64, amount uint64)`

Returns `amount` collateral to the caller.

- **Oracle:** it requires a usable oracle price, even when the caller has no debt.
- **Health:** if the caller has debt, the position must remain healthy afterwards (health factor at least 1.0), otherwise `cribb: position would be unhealthy after withdrawal`.
- **Position size:** it fails with `cribb: insufficient collateral` if `amount` exceeds the deposited collateral.
- **Pause:** withdrawal is blocked while the market is paused.

## 7.8 Borrowing and Repayment

### `Borrow`

`Borrow(cur realm, marketID uint64, amount uint64, maxDebtShares uint64) uint64`

Borrows `amount` ugnot against the caller's collateral and returns the debt shares created.

- **Payment:** it accepts no coins.
- **Slippage:** it fails with `cribb: slippage limit violated` if more than `maxDebtShares` would be created. Use `PreviewBorrowShares`.
- **Liquidity:** it fails with `cribb: insufficient market liquidity` if `amount` exceeds available liquidity or cash.
- **Capacity:** the caller's resulting debt must not exceed the maximum allowed by the market's LTV (`cribb: borrow exceeds collateral capacity`), and must be at least the market's minimum debt (`cribb: resulting debt below the market minimum`).
- **Oracle:** a usable oracle price is required.
- **Blocked when:** the market is paused or carries bad debt.

### `Repay`

`Repay(cur realm, marketID uint64) uint64`

Applies the attached `ugnot` to the caller's debt and returns the amount actually applied. Any excess is refunded to the caller.

- **Payment and caller:** attach exactly one `ugnot` coin. The call must be a direct user call.
- **No debt:** if the caller has no debt, the call fails with `cribb: position has no debt`.
- **Dust:** a partial repayment that would leave a remaining debt below the market minimum fails with `cribb: repayment would leave debt dust`. Repay the full balance instead.
- **Availability:** repayment is allowed in paused and impaired markets.

### `Liquidate`

`Liquidate(cur realm, marketID uint64, borrower address, minCollateralOut uint64) (uint64, uint64)`

Repays part of an unhealthy borrower's debt with the attached `ugnot` and sends the caller collateral plus the liquidation bonus. It returns the ugnot repaid and the collateral base units received.

- **Payment and caller:** attach exactly one `ugnot` coin. The call must be a direct user call. Any attached amount beyond what is repaid is refunded.
- **Eligibility:** the borrower's position must be liquidatable (`cribb: position is not liquidatable` otherwise). Tiny repayments that would seize no collateral fail with `cribb: repay amount too small to seize any collateral`.
- **Slippage:** it fails with `cribb: slippage limit violated` if less than `minCollateralOut` would be received. The realm provides no liquidation preview view, so there is no on-chain helper for choosing this value.
- **Oracle:** a usable oracle price is required. Liquidation is allowed while a market is paused.
- **Bad debt:** if a liquidation exhausts the borrower's collateral and debt remains, the remainder is written off. Reserves absorb what they can, and any unabsorbed amount is recorded as bad debt and reduces lenders' claims. A market with unabsorbed bad debt is marked impaired (`cribb: market carries unabsorbed bad debt`) and stops accepting new supply, collateral deposits and borrowing.

## 7.9 Oracle Operations

Cribb uses a global registry of authorized reporters with a per-market quorum.

### `SubmitPrice`

`SubmitPrice(cur realm, marketID uint64, price uint64)`

Records the caller's price observation for a market.

- **Access:** only registered reporters may call it (`cribb: caller is not an authorized price reporter`). It accepts no coins.
- **Input:** the price must be greater than zero (`cribb: zero price`) and uses the `PriceScale` convention above.
- **Height:** the observation height is always the real chain height. Callers cannot set it.
- **One entry per reporter:** a reporter stores one latest observation per market, so it can only overwrite its own.
- **Aggregation:** once the number of reporters with a fresh observation reaches the market's quorum, the median of the fresh prices becomes the market price. With an even count, it is the floor of the mean of the two middle values.
- **Freshness:** an observation is fresh when it is not in the future and is no older than `MaxPriceAgeBlocks`.
- **Circuit breaker:** if the new aggregate price moves beyond `MaxPriceJumpBps` from the last accepted price, the market's oracle is marked tripped. The call does not fail. The old price is kept but is not usable, so `Borrow`, `WithdrawCollateral` and `Liquidate` are blocked until the oracle recovers. An in-band price after a trip clears it.

### Usable price rules

`Borrow`, `WithdrawCollateral` and `Liquidate` require a usable price. The realm refuses with one of:

- `cribb: no valid oracle price (uninitialised, tripped or paused)`
- `cribb: oracle price is stale`
- `cribb: insufficient fresh oracle quorum`

### Administrator oracle functions

- `AddReporter(reporter)` registers a reporter. The registry holds at most 32 (`cribb: reporter limit reached`), and duplicates fail with `cribb: reporter already registered`.
- `RemoveReporter(reporter)` removes one (`cribb: caller is not an authorized price reporter` if the address is not registered). Removed reporters no longer count toward quorum.
- `RecoverOracle(marketID)` re-baselines a tripped market. The administrator does not supply a price: the new price is the median of the current fresh, quorum-sufficient reporter observations. It fails with `cribb: oracle circuit breaker is not tripped` if the market is not tripped, or `cribb: insufficient fresh oracle quorum` if the quorum is not met.

Nothing in the oracle authenticates the truth of a price. It relies on the honesty and availability of the registered reporters.

## 7.10 Read-Only Queries

The read-only functions never change state and attach no coins. They are meant to be called through the node's query interface.

**Common conventions**

- Every `uint64` field in the JSON is a quoted decimal string, so large values keep their precision. Parse them as big integers.
- Booleans are JSON booleans. Unknown values are `null`.
- `asOfHeight` is supplied by the caller (use the latest block height from the node). The views do not read the chain height themselves. With `asOfHeight` of 0, or a height not above the market's last accrual, stored values are returned (`"accrued": false`) and price usability is reported as unknown (`null`).
- An unknown market ID panics with `cribb: unknown market`. Market IDs run from 1 to `MarketCount()`.

| Function | Returns |
|---|---|
| `MarketCount() uint64` | Number of markets |
| `MarketJSON(marketID, asOfHeight uint64) string` | One market: identity, full risk configuration, accounting totals (accrued to `asOfHeight` when possible), utilization, borrow rate, and oracle status |
| `PositionJSON(marketID uint64, user address, asOfHeight uint64) string` | One account's supply, debt, collateral, and, when a usable price exists, health factor, borrowing power and liquidation status |
| `OracleJSON(marketID, asOfHeight uint64) string` | The market's quorum and every registered reporter's latest price, height and freshness |
| `PreviewSupplyShares(marketID, assets, asOfHeight uint64) uint64` | Shares `Supply` would mint |
| `PreviewWithdrawShares(marketID, assets, asOfHeight uint64) uint64` | Shares `Withdraw` would burn |
| `PreviewBorrowShares(marketID, assets, asOfHeight uint64) uint64` | Debt shares `Borrow` would create |
| `RealmAddress() string` | The realm's address, the spender for collateral allowances |
| `Render(path string) string` | A markdown overview of all markets; it ignores `path` |

Use the preview functions to set `minShares`, `maxShares` and `maxDebtShares`.

`MarketJSON` includes `id`, `tokenPath`, `creator`, `createdHeight`, `paused`, `config` (twelve risk fields), `totalSupplyAssets`, `totalSupplyShares`, `totalBorrowAssets`, `totalBorrowShares`, `totalReserves`, `cash`, `availableLiquidity`, `totalCollateral`, `badDebtAssets`, `reserveAbsorbed`, `utilizationWad`, `borrowRateWad`, and an `oracle` object with `hasPrice`, `price`, `priceHeight`, `tripped`, `minQuorum`, `registeredReporters`, `freshReporters`, `usable` and `unusableReason`.

`PositionJSON` includes `supplyShares`, `supplyAssets`, `borrowShares`, `debtAssets`, `collateral`, `priceUsable`, `collateralValue`, `maxAdditionalBorrow`, `healthFactorWad`, `liquidatable` and `liquidationMaxRepay`. The price-dependent fields are `null` unless `priceUsable` is true.

These views support display and integration. They do not replace the checks the realm performs during a transaction.

## 7.11 Events and State Structures

### State

Persistent state is organized around markets and per-user positions.

- **Market state:** each market records its ID, collateral token path, creator, creation height, initial risk configuration, accounting totals, cash, total collateral, bad debt and reserve absorption, paused flag, last accepted price and height, oracle-tripped flag, and minimum quorum.
- **Position:** each account in each market has supply shares, borrow shares and a collateral amount.
- **Oracle:** the realm keeps a global reporter registry and one latest observation per reporter per market.
- **Administration:** the realm keeps the current administrator and any pending administrator.

The engine and its state are unexported. Read state through the views above.

### Events

The realm does not emit chain events from these operations, and conventional EVM event logs and Solidity ABI conventions do not apply on Gno.land.

Administrative actions (adding and removing reporters, pausing, unpausing, oracle recovery, and administrator handover) and oracle trips are written to an internal audit log inside the realm. No exported view reads this log. Confirm the outcome of a transaction from its execution result and from the views.

## 7.12 Error Handling

An entry point that fails panics with a message beginning `cribb:`. The VM reverts the transaction, including attached coins. A submitted transaction has not succeeded until its execution result is confirmed.

### Calling-convention errors

| Message | Meaning |
|---|---|
| `cribb: payable functions must be called directly by a user (maketx call)` | `Supply`, `Repay` or `Liquidate` was called through another realm or `maketx run` |
| `cribb: exactly one coin (ugnot) must be attached` | A payable function got no coin, or more than one |
| `cribb: only a positive ugnot amount may be attached` | The coin was not `ugnot`, or the amount was not positive |
| `cribb: this function does not accept coins` | Coins were attached to a non-payable function |
| `cribb: invalid realm capability` | The realm capability was not valid for the call |
| `cribb: reentrant call` | The realm's reentrancy lock was already held |

### Market and position errors

| Message | Typical cause |
|---|---|
| `cribb: unknown market` | Market ID does not exist |
| `cribb: market is paused` | The market is paused |
| `cribb: market carries unabsorbed bad debt` | The market is impaired |
| `cribb: zero amount` | An amount argument or attached amount was 0 |
| `cribb: amount out of range` | An amount was out of the allowed range |
| `cribb: slippage limit violated` | A `minShares`, `maxShares`, `maxDebtShares` or `minCollateralOut` guard was not met |
| `cribb: insufficient market liquidity` | Not enough available liquidity or cash |
| `cribb: insufficient shares` | Withdrawing more than the caller's supply shares |
| `cribb: insufficient collateral` | Withdrawing more collateral than deposited |
| `cribb: borrow exceeds collateral capacity` | Resulting debt above the LTV limit |
| `cribb: position would be unhealthy after withdrawal` | Collateral withdrawal would leave the position unhealthy |
| `cribb: position has no debt` | Repaying with no debt |
| `cribb: repayment would leave debt dust` | Partial repayment would leave debt below the minimum |
| `cribb: resulting debt below the market minimum` | Borrow would leave debt below the minimum |
| `cribb: position is not liquidatable` | Liquidating a healthy position |
| `cribb: collateral too small to liquidate` | Position holds too little collateral to liquidate |
| `cribb: repay amount too small to seize any collateral` | Liquidation repayment is too small |

### Market creation errors

| Message | Typical cause |
|---|---|
| `cribb: invalid oracle quorum` | Quorum is 0 or above 32 |
| `cribb: a market for this collateral token already exists` | A market already exists for this token key |
| `cribb: collateral token not registered` | The key is not in the GRC20 registry |
| `cribb: token decimals do not match market config` | `collateralDecimals` differs from the token |
| `cribb: invalid GRC20 registry key (expected gno.land/r/<path>.<SYMBOL>)` | The key is malformed |

Configuration validation errors are listed in the Risk configuration limits table.

### Oracle errors

| Message | Typical cause |
|---|---|
| `cribb: no valid oracle price (uninitialised, tripped or paused)` | No accepted price yet, or the breaker is tripped |
| `cribb: oracle price is stale` | Last accepted price is older than `MaxPriceAgeBlocks` |
| `cribb: insufficient fresh oracle quorum` | Too few fresh reporter observations |
| `cribb: oracle circuit breaker is not tripped` | `RecoverOracle` on a healthy market |
| `cribb: caller is not an authorized price reporter` | `SubmitPrice` from an unregistered address |
| `cribb: reporter already registered` | `AddReporter` for an existing reporter |
| `cribb: reporter limit reached` | Registry already has 32 reporters |
| `cribb: zero price` | Reporting a price of 0 |

### Token and balance errors

| Message | Typical cause |
|---|---|
| `cribb: token balance of the account is too small` | User lacks the collateral tokens |
| `cribb: token allowance granted to the Cribb realm is too small` | The realm was not approved for enough tokens |
| `cribb: token transfer failed` | A token transfer failed |
| `cribb: token balance change does not equal requested amount` | Fee-on-transfer or misreporting token |
| `cribb: token reported a negative balance` | Token returned an invalid balance |
| `cribb: native coin transfer failed` | A native payout failed |
| `cribb: realm native balance does not back accounted cash` | Solvency check failed |
| `cribb: realm token balance does not back accounted collateral` | Collateral solvency check failed |
| `cribb: accounting invariant violated` | An internal accounting check failed |

### Administration errors

| Message | Typical cause |
|---|---|
| `cribb: caller is not the administrator` | An administrator function was called by someone else |
| `cribb: caller is not the pending administrator` | `AcceptAdmin` by an address that was not proposed |

The pure package can also return arithmetic errors such as `cribb: arithmetic overflow` and `cribb: operation would mint or burn zero shares`.

## 7.13 Access Control

Cribb is permissionless for markets and lending, with a small administrator and reporter layer.

### Anyone

Any account can create a market, supply, withdraw its own supply, deposit and withdraw its own collateral, borrow, repay and liquidate. Position-changing calls only affect the caller's own position, except `Liquidate`, which acts on the borrower named in the call.

### Direct user calls

`Supply`, `Repay` and `Liquidate` carry payment and must be called directly by a user with `maketx call`. Other realms, and `maketx run`, cannot call them. Functions that take no payment reject any attached coins.

### Reporters

Only addresses registered by the administrator can call `SubmitPrice`. Each reporter can overwrite only its own observation.

### Administrator

The administrator can add and remove reporters, pause and unpause markets, recover a tripped oracle, and propose a successor. Pausing a market blocks new supply, collateral deposits, collateral withdrawals and borrowing in it. Repayment, supplier withdrawal and liquidation stay available.

None of the exported administrator functions moves user funds or sets a price directly.

The initial administrator is the namespace owner address. Administrator handover takes two steps: `ProposeAdmin(next)` by the current administrator, then `AcceptAdmin()` by the proposed address. Until it accepts, the current administrator keeps control.

## 7.14 Integration Guidance

Developers integrating with Cribb should:

1. Connect to the correct Gno.land network.
2. Use the realm and package paths above, and get the realm's address from `RealmAddress()`.
3. Read market, position and oracle data from the JSON views, passing the latest block height as `asOfHeight`.
4. Parse every `uint64` field as a big integer and never as a floating-point number.
5. Call only the exported realm functions listed above.
6. Send `Supply`, `Repay` and `Liquidate` as direct user calls with exactly one `ugnot` coin.
7. Approve the realm address on the token realm before `DepositCollateral`.
8. Use the preview functions to set the slippage guards.
9. Treat a transaction as successful only after its execution result is confirmed, and show the `cribb:` message when it fails.
10. Test against the current Onyx testnet deployment.

## 7.15 Deployment and Security Disclaimer

Cribb is experimental software deployed on the Gno.land Onyx testnet.

This reference describes the current source. It is not a security certification.

The protocol has not undergone an independent security audit. Liquidation behaviour and certain wallet transaction flows require further verification. The GRC20 registry integration was tested locally and its behaviour against the registry deployed on Onyx should be confirmed before relying on it. The oracle depends on trusted reporters.

Do not use real funds or treat the testnet deployment as production-ready.
