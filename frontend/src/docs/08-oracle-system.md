# 08 — Oracle System

This page describes the oracle as implemented in the realm source (`oracle.gno`, `SubmitPrice`, the oracle view functions) and in the pure package's price validation. Function names, error messages and limits are taken from that source.

## Demo deployment

On the testnet demo, a single admin-controlled reporter (a scheduled job in `controlled-oracle/`) posts prices chosen by the team. They do not track a real market. The realm's oracle rules are unchanged.

## 8.1 Oracle Design

Cribb uses a reporter-based oracle to provide collateral prices for lending markets.

The oracle supplies the pricing data needed to evaluate collateral value, borrowing capacity and position health. Cribb does not assume that every collateral asset has a universal price feed. Prices come from reporters that the protocol administrator has authorized.

The design has two layers:

- **A global reporter registry.** The administrator maintains one list of authorized reporters, with at most 32 entries. The same registry serves every market.
- **Per-market settings and state.** Each market has its own minimum quorum, maximum price age, maximum price jump, and its own price state (last accepted price, the height it was accepted at, and a tripped flag).

The current design includes:

- Reporter-based price submission.
- Reporter authorization by the administrator.
- A per-market minimum oracle quorum.
- Price precision and denomination rules.
- Price freshness validation.
- Maximum price-jump validation with a circuit breaker.
- Market-specific oracle state.

Oracle correctness is essential to the lending system. Incorrect or unavailable prices can affect borrowing decisions and the ability to identify risky positions.

## 8.2 Price Reporting

Prices are submitted by authorized reporters through `SubmitPrice(marketID, price)`.

When a reporter submits a price:

1. The caller must be a registered reporter, or the call fails with `cribb: caller is not an authorized price reporter`.
2. The price must be greater than zero (`cribb: zero price`).
3. The realm stores the observation for that reporter and market. The observation height is the real chain height, and callers cannot set it.
4. Each reporter keeps one latest observation per market, so a reporter can only overwrite its own entry.
5. The realm counts the registered reporters whose observation for this market is fresh. If that count is below the market's quorum, nothing more happens. The observation is kept and the call succeeds, but no new market price is produced.
6. If the quorum is met, the market price becomes the median of the fresh prices. With an even number of prices, it is the floor of the mean of the two middle values.
7. The new price is checked against the last accepted price (see Price Manipulation Risks). A passing price is accepted and recorded at the current height.

Submitting a price does not by itself change a market's price unless a fresh quorum exists. A single reporter cannot set the market price when the quorum is greater than one.

Reporters are registered globally, so a registered reporter can submit prices for any market. The realm does not let a market creator choose which reporters count for their market.

The oracle depends on the availability and reliability of its reporters. A market may be unable to obtain a usable price when the required reporting conditions are not met.

## 8.3 Reporter Permissions

Reporter authorization is controlled by the protocol administrator:

- `AddReporter(reporter)` registers an address. It fails if the address is already registered (`cribb: reporter already registered`) or the registry already holds 32 reporters (`cribb: reporter limit reached`).
- `RemoveReporter(reporter)` removes an address. A removed reporter stops counting toward any market's quorum immediately.

The initial administrator is the namespace owner address. The administrator role can be handed over in two steps with `ProposeAdmin` and `AcceptAdmin`.

The administrator controls who may report, but cannot set a price directly. The only administrator action that changes a price is `RecoverOracle`, which takes the median of the reporters' own current fresh observations.

Each market's quorum is set when the market is created and must be between 1 and 32. A higher quorum can reduce dependence on a single reporter, but it makes price availability harder when reporters are offline. A quorum larger than the number of registered reporters can never be met.

Reporter authorization and quorum are important trust assumptions in the current design.

## 8.4 Price Precision and Denomination

A price is only meaningful when contracts and applications agree on the asset, the quote denomination and the numerical precision.

In Cribb:

- A price is stored as a `uint64`.
- It is the value of **one whole collateral token, in ugnot, multiplied by 1,000,000** (the `PriceScale`).
- 1 GNOT equals 1,000,000 ugnot.

For example, a token worth 2 GNOT has a price of 2,000,000,000,000 (2 × 1,000,000 ugnot × 1,000,000).

The realm turns a collateral amount into a value in ugnot as:

`amount × price ÷ (10^collateralDecimals × 1,000,000)`

Collateral decimals and oracle price precision are separate. Collateral decimals describe how the token's quantities are written, and are fixed when the market is created. They must equal the token's actual decimals, and cannot exceed 18. The price scale is fixed by the protocol.

A reporter that submits a price in the wrong scale, for the wrong asset, or in the wrong denomination will make the collateral valuation wrong even though the number looks valid. The realm cannot detect this.

Integrations must keep exact integer values. The JSON views return every `uint64` as a quoted decimal string. Converting them to floating-point numbers can introduce rounding errors.

## 8.5 Price Freshness

Each market has a maximum price age, measured in blocks (`MaxPriceAgeBlocks`, which must be greater than zero).

Freshness is checked in two places:

- **Reporter observations.** An observation is fresh when its height is not in the future and is no older than the maximum price age. Only fresh observations count toward the quorum.
- **The accepted market price.** When an operation needs the price, the last accepted price must itself be no older than the maximum price age.

A stricter age limit reduces reliance on outdated prices, but it can reduce availability when reporters are inactive or the network is slow. Market creators should set it from the reporting frequency they can expect and the volatility of the asset.

A price being available does not mean it is fresh enough to use.

## 8.6 Oracle Quorum and Availability

The quorum is the number of registered reporters that must have a fresh observation for the market. Each reporter counts once. For example, a quorum of three needs fresh observations from three different registered reporters.

The quorum is checked at two points:

- When a price is submitted, to decide whether a new market price can be produced.
- When an operation uses the price, to confirm that enough fresh observations still exist.

The second check matters. A market can hold an accepted price that is still within its age limit and yet be unusable, because reporters have gone quiet or been removed and the fresh count has fallen below the quorum. The operation then fails with `cribb: insufficient fresh oracle quorum`.

If too few authorized reporters are active, a market may be unable to obtain a usable price even when the asset's market price is easy to observe elsewhere. Availability matters most during volatile periods, when timely updates are needed.

## 8.7 Stale Price Handling

A price is unusable when it does not meet the market's rules. The realm checks, in order:

1. There is an accepted price, and the oracle is not tripped. Otherwise: `cribb: no valid oracle price (uninitialised, tripped or paused)`.
2. The accepted price is within the maximum age. Otherwise: `cribb: oracle price is stale`.
3. Enough reporters have fresh observations. Otherwise: `cribb: insufficient fresh oracle quorum`.

Three operations require a usable price:

- `Borrow`.
- `WithdrawCollateral`, even for a user with no debt.
- `Liquidate`.

These operations do not need a price: `Supply`, `Withdraw` (suppliers), `DepositCollateral` and `Repay`. Users can always repay debt and add collateral while a price is unusable.

An unusable price can also stop liquidations, so unhealthy positions may not be liquidated until a usable price returns. This is one reason oracle availability affects the whole market and not only borrowers.

Oracle failure does not mean collateral has lost value. It means the protocol cannot safely rely on the price information it has.

You can inspect a market's oracle state without sending a transaction. `MarketJSON` returns an `oracle` object with `hasPrice`, `price`, `priceHeight`, `tripped`, `minQuorum`, `registeredReporters`, `freshReporters`, `usable` and `unusableReason`. `OracleJSON` lists each registered reporter's latest price, height and freshness. Pass the latest block height as `asOfHeight`. With `asOfHeight` of 0, freshness and usability are returned as `null`.

## 8.8 Price Manipulation Risks

Oracle systems face several kinds of risk.

### Reporter Compromise

A reporter may submit incorrect or manipulated prices if its keys or reporting infrastructure are compromised.

### Reporter Collusion

Reporters may coordinate to submit misleading prices. Enough colluding reporters can meet the quorum and move the median without providing independent information.

### Delayed Reporting

Slow or missing reports can leave the protocol relying on old prices, or with no usable price at all.

### Market Volatility

Rapid collateral price moves can make a recently accepted price inaccurate.

### Price-Jump Validation and the Circuit Breaker

Each market has a maximum price jump, in basis points of the last accepted price. When a new median is computed, the realm compares it with the last accepted price. If the difference, up or down, is larger than the allowed jump, the oracle is marked as **tripped**.

When the oracle trips:

- The submission does not fail. The reporters' observations are kept.
- The old price is kept but is no longer usable, so borrowing, collateral withdrawal and liquidation are blocked until the oracle recovers.

A tripped oracle recovers in one of two ways:

- A later median that is within the allowed jump of the kept price clears the trip.
- The administrator calls `RecoverOracle(marketID)`. The administrator supplies no price. The realm sets the new price to the median of the currently fresh observations, and only if the quorum is met. It fails with `cribb: oracle circuit breaker is not tripped` if the market is not tripped. Jump protection stays on after recovery.

This is a validation mechanism, not a guarantee of correctness. A real, large market move can trip it and halt a market, while a slow series of small changes can stay inside the limit.

### The First Price

The first price of a market has no earlier price to compare with, so the jump check does not apply to it. It is accepted on the strength of the reporters alone. Nobody should treat a market's first reported price as verified.

### Incorrect Asset Pricing

A reporter may submit a price for the wrong asset, the wrong denomination or the wrong scale. The number may look valid and still be wrong.

### Shared Infrastructure Risk

If several reporters use the same data source or infrastructure, their reports are less independent than their separate addresses suggest.

Oracle security depends on more than the number of reporters. Independence, data quality, operational security and monitoring all matter.

## 8.9 Planned GnoSwap Integration

Cribb's roadmap includes integrating GnoSwap as an oracle improvement.

The intended direction is to widen the protocol's pricing infrastructure and improve access to market prices.

Potential benefits include:

- Broader access to collateral pricing information.
- Improved oracle integration options.
- Less dependence on manually coordinated reporting.
- Better support for additional collateral markets.

GnoSwap integration is planned. It is not a deployed or operational part of Cribb. Until it is implemented, tested and verified, the reporter-based oracle described on this page is the current design.

## 8.10 Oracle Configuration for Market Creators

When creating a market, pay particular attention to these parameters:

| Parameter | Purpose | Allowed range |
|---|---|---|
| Minimum oracle quorum (`minOracleQuorum`) | Fresh reporter observations needed | 1 to 32 |
| Maximum price age (`maxPriceAgeBlocks`) | Maximum observation and price age, in blocks | Greater than 0 |
| Maximum price jump (`maxPriceJumpBps`) | Largest allowed move from the last accepted price, in basis points | 1 to 10,000 |
| Collateral decimals (`collateralDecimals`) | Precision used to interpret collateral quantities | 0 to 18, and must match the token |

These values affect both the reliability and the availability of a market.

- A configuration that is too permissive can expose the market to unreliable prices.
- A configuration that is too restrictive can block borrowing, collateral withdrawal and liquidation when reporters cannot meet the conditions.

Because the reporter registry is global and controlled by the administrator, a market creator cannot choose the reporters. Before creating a market, confirm that enough reporters are registered to satisfy the quorum you choose, and that they will actually report prices for that collateral token.

There is no universally safe configuration. Evaluate the asset's liquidity, volatility, reporting frequency and the oracle's trust assumptions before launching a market.

## 8.11 Oracle Trust Assumptions

Using Cribb means accepting the oracle's external trust dependencies.

The protocol relies on:

- A single administrator address to decide who may report.
- Honest price submissions from the registered reporters.
- Enough independent reporters taking part.
- Reporters using the correct asset, denomination and scale.
- Timely updates.
- Correct implementation of the validation rules.

A valid-looking oracle response does not guarantee that the price matches the asset's market value. Configuration reduces some risks but cannot remove manipulation, data failures or unexpected market conditions.

## 8.12 Summary

Cribb's current oracle uses administrator-authorized reporters, a per-market quorum, median aggregation, freshness checks and a price-jump circuit breaker to provide collateral prices.

These mechanisms support the protocol's risk calculations but add availability and trust assumptions. A stale, tripped or under-reported oracle blocks borrowing, collateral withdrawal and liquidation, while leaving supply, repayment and collateral deposits available.

GnoSwap integration is planned as a future improvement. Until it is implemented and verified, evaluate each market against the limits of the reporter-based system.

Cribb remains experimental software on the Gno.land Onyx testnet and has not undergone an independent security audit.


## Automated oracle updater (experimental, not yet deployed)

An off-chain cron job in `updater/` can submit GnoSwap ORACLE-grade TWAP prices through the existing reporter mechanism. It sends nothing by default, uses mainnet GnoSwap data as a reference, and cannot verify the observation time of a price. On-chain oracle rules are unchanged. See `updater/README.md`.

## 8.x Price source disclosure and status

**Mainnet reference price — not Onyx-native market pricing.** Where prices are posted by Cribb's automated updater, they come from GnoSwap's public API, which reflects the mainnet chain, not Onyx. A token with the same path on Onyx is a different asset. These prices are not verified Onyx market prices, and the app cannot verify the source of any price a reporter submits. The updater is experimental, not deployed, and sends nothing unless an operator enables it.

The market price is the median of all fresh prices from registered reporters. It is not the latest reporter's price, and a quorum of 1 means at least one fresh reporter, not exactly one.

The market page shows two separate indications: the **on-chain oracle** (usable, stale, tripped, or no price, which is what the realm itself enforces) and the **updater source** (healthy, source unavailable, insufficient liquidity). Source status appears only when an updater status report is available and recent; otherwise it reads "not reported (unverified)". A source failure never disables repayment or any other action: when the on-chain price is stale or tripped the realm itself blocks borrowing, collateral withdrawal and liquidation, while repayment, collateral deposit and lender withdrawal do not need a price.
