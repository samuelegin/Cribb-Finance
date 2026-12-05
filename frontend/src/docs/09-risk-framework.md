# 09 — Risk Framework

This page describes Cribb's risks as they follow from the realm and pure-package source. Where it states a rule (a limit, an access condition or a liquidation formula), that rule is taken from the code.

## 9.1 Risk Framework Overview

Cribb Finance provides isolated lending markets, each with its own collateral configuration, liquidity accounting and risk parameters.

Market isolation limits direct financial exposure between markets, but it does not remove protocol-wide or external risks.

Every lending market carries risks from collateral value, liquidity, borrowing demand, interest rates, oracle reliability and smart contract execution.

The Cribb risk framework is built around:

- Isolated market accounting.
- Collateralization requirements.
- Market-specific risk parameters.
- Utilization-based interest rates.
- Oracle validation.
- Liquidation.
- Reserve accounting and bad-debt write-off.

These mechanisms are meant to manage lending-market risk. They are not guarantees against loss.

## 9.2 Market Isolation

Each Cribb market keeps its own accounting and configuration for its collateral asset. This includes:

- Supplied GNOT liquidity and supply shares.
- Outstanding borrowing and debt shares.
- Collateral deposits and user positions.
- Risk parameters.
- Interest-rate configuration.
- Reserves.
- Oracle state (last accepted price and tripped flag).
- Pause status and bad-debt record.

The realm allows one market per collateral token key, so a given collateral asset has a single market.

Isolation means one market's liquidity, collateral and bad debt are not pooled with another's. A market using one GRC20 asset does not draw on another market's GNOT or collateral.

Isolation has limits. All markets share:

- **The same code.** A bug in the realm or the pure package can affect every market.
- **One realm address.** The realm holds every market's GNOT and collateral under a single address. Separate ledgers divide the claims, but the funds sit in one contract, and the realm checks that its total balance backs the accounted totals.
- **One administrator.** A single address controls the reporter registry, pausing, oracle recovery and administrator handover.
- **One reporter registry.** The same registered reporters serve every market.
- **External dependencies.** These include the Gno.land network, the GRC20 registry, wallets and RPC infrastructure.

A failure in any shared component can affect several markets at once.

## 9.3 Collateral Risk

Collateral risk arises when the value or usability of the asset borrowers deposit changes.

If collateral value falls, a borrower's position can drop below the required collateralization. Positions become liquidatable when debt exceeds the collateral value multiplied by the market's liquidation threshold.

### Price Volatility

Prices can move quickly. A sudden fall reduces the value securing debt, and can outrun both the oracle and liquidators.

### Liquidity Risk of the Collateral

An asset can have a quoted price but too little market liquidity to sell at that price. Liquidators receive collateral, not GNOT, so a thin collateral market makes liquidation less attractive and can leave debt uncovered.

### Token Contract Risk

External GRC20 contracts can contain bugs, transfer restrictions, freezing powers or administrative controls.

The realm moves collateral through the token's registry entry. A token whose transfers fail or are blocked can make `WithdrawCollateral` and `Liquidate` fail, which can lock a user's collateral or prevent liquidation of a position. A failed token movement reverts the whole transaction.

### Token Compatibility Risk

A token being registered or following the GRC20 interface does not make it suitable collateral. The realm applies some protections:

- The token's decimals must match the market's `collateralDecimals`.
- Collateral deposits that do not change the realm's token balance by exactly the amount sent (for example, fee-on-transfer or rebasing tokens) are rejected.
- The realm checks that its token balance backs the accounted collateral.

These checks do not make a token safe. Market creators should still assess an asset's behaviour, liquidity, decimal precision and oracle availability before creating a market.

## 9.4 Liquidity Risk

Liquidity risk arises when a market cannot meet a borrow or withdrawal request when it is made.

GNOT supplied by lenders funds borrowing. A market with little available liquidity cannot satisfy a borrow even for a borrower with enough collateral. Suppliers may likewise be unable to withdraw everything they ask for while much of the market is borrowed.

A supplier's withdrawal is limited by the market's available liquidity and its cash. Reserves are not lendable and do not count as available liquidity.

Liquidity depends on:

- Total supplied liquidity.
- Outstanding borrowing.
- Borrowing demand and repayment activity.
- Market utilization.
- Whether the market is impaired by bad debt.

Supplying does not guarantee immediate withdrawal. Check a market's `availableLiquidity` and utilization before depositing.

## 9.5 Interest Rate Risk

Each market has its own utilization-based interest-rate model. The borrow rate follows a two-slope curve: it starts at the base rate, rises along the low slope up to the utilization kink, and then rises along the high slope.

Rates are variable. Higher utilization raises borrowing costs and lowers them when utilization falls. Borrowers should allow for rate increases, and suppliers should understand that earnings depend on real borrowing activity and on the reserve factor taken from interest.

The protocol limits each rate parameter and their sum, and limits the reserve factor to half of interest. Within those limits a market creator can still set steep rates.

Interest accrues when a market is next used. If a market sits unused for an extremely long time, accrual is processed in chunks up to a limit. Beyond that limit, operations on the market fail with `cribb: accrual interval too long`.

## 9.6 Oracle Risk

Cribb's oracle is reporter-based. Prices feed collateral valuation, borrowing capacity, withdrawal checks and liquidation.

Oracle risks include:

- Incorrect price submissions, or prices in the wrong scale or denomination.
- Reporter compromise or collusion.
- Too few active reporters to meet the quorum.
- Delayed or stale prices.
- Manipulation in volatile markets.
- An unverified first price, because the first price of a market has no jump reference.
- A single administrator controlling the reporter registry.

The configurable quorum, freshness limit and price-jump circuit breaker reduce some of these risks. They cannot guarantee accurate prices.

When the oracle has no usable price (none yet, stale, below quorum, or tripped), `Borrow`, `WithdrawCollateral` and `Liquidate` are blocked. Supply, supplier withdrawals, collateral deposits and repayment still work. The consequences are:

- Borrowers cannot withdraw collateral until a usable price returns, even if they have no debt.
- Unhealthy positions cannot be liquidated until a usable price returns.
- If the administrator removes reporters, or reporters stop reporting, the same effects follow.

GnoSwap integration is planned. It is not a current risk control.

## 9.7 Smart Contract Risk

Cribb depends on the correctness of its pure package, its realm, its token integration and the infrastructure around them.

### Implementation Bugs

Errors in calculations, state changes or validation can cause wrong accounting or unexpected behaviour. Arithmetic is overflow-checked, but that does not rule out mistakes.

### Access Control Errors

Wrong permission checks could allow unauthorized operations or block legitimate ones. Payable functions (`Supply`, `Repay`, `Liquidate`) require a direct user call so that the attached amount can be trusted. A mistake in that rule would affect payment accounting.

### Accounting Errors

Mistakes in share calculations, debt updates, rounding or interest accrual could create gaps between expected and recorded balances. The realm re-checks its accounting identities and its native and token backing after each change, and aborts the transaction if a check fails. A failed check can also block an operation, so these safeguards are a source of availability risk as well as protection.

### External Contract Behaviour

Collateral tokens and the GRC20 registry sit outside Cribb's control.

### Administration Risk

The administrator can add and remove reporters, pause and unpause markets, recover a tripped oracle and hand over the role. The exported administrator functions do not move user funds or set a price directly. Administrator actions can still affect users. Removing reporters can make a market's oracle unusable. Pausing blocks new supply, collateral deposits, collateral withdrawals and borrowing, but leaves repayment, supplier withdrawals and liquidation available.

Cribb has not undergone an independent security audit. Passing development tests does not show the protocol is free of vulnerabilities.

## 9.8 Liquidation Mechanics

Liquidation addresses positions that no longer meet the market's collateralization requirement.

**Eligibility.** A position is liquidatable when its debt is greater than its collateral value multiplied by the liquidation threshold. This is the same as a health factor below 1.0. The threshold must be set above the LTV, so a newly opened position is not immediately liquidatable.

**Who can liquidate.** Any account can call `Liquidate(marketID, borrower, minCollateralOut)`, as a direct user call with exactly one `ugnot` coin attached. A usable oracle price is required. Liquidation is allowed while a market is paused.

**How much.** One liquidation can repay at most 50% of the borrower's debt. If that would leave less than the market's minimum debt, it can repay the whole debt. A liquidator who attaches more than the allowed amount is refunded the excess.

**What the liquidator receives.** The liquidator receives collateral worth the repaid debt plus the liquidation bonus, valued at the oracle price. The bonus is capped at 15% by the protocol. If the borrower's collateral is not enough, the repayment is reduced and the liquidator takes all remaining collateral. A liquidator never pays debt and receives nothing: requests too small to seize any collateral fail.

**Safety margin.** Config validation requires that at the liquidation threshold, collateral value still covers the debt plus the bonus. This margin only holds if liquidation happens before prices fall past it.

Liquidation carries risks:

- The price may move before the liquidation transaction executes.
- Collateral may be hard to sell for GNOT at the oracle price.
- The oracle may be stale, tripped or short of quorum, which blocks liquidation entirely.
- Liquidators may not act in time, or network congestion may delay them.
- A collateral token that blocks transfers can make liquidation fail.
- The realm has no liquidation preview, so liquidators cannot read an exact expected `minCollateralOut` from the realm. They must compute it themselves.

**Current verification status:** Liquidation behaviour needs further dedicated testing and verification. Do not assume liquidation is proven under all market conditions.

## 9.9 Bad Debt Scenarios

Bad debt arises when the collateral recovered cannot cover the outstanding debt.

Possible causes include:

- A sudden collateral price crash that outpaces liquidation.
- Oracle failure or manipulation.
- No liquidators, or insufficient incentive for them.
- Illiquid or blocked collateral.
- Delayed liquidation.
- Poorly chosen risk parameters.
- Smart contract or accounting errors.

The realm has a defined write-off path. When a liquidation uses up a borrower's collateral and debt remains, the remainder is written off:

1. **Reserves absorb first.** The market's reserves cover as much of the remaining debt as they can.
2. **Suppliers bear the rest.** Any amount reserves cannot cover is recorded as bad debt, and the supplied assets owed to lenders are reduced by that amount. Because supply shares are unchanged, the loss is shared across the market's suppliers in proportion to their shares.

A market that carries unabsorbed bad debt becomes **impaired**. It rejects new supply, new collateral deposits and new borrowing (`cribb: market carries unabsorbed bad debt`). Repayment, supplier withdrawals, collateral withdrawals and liquidation remain available. The exported interface has no function to recapitalize an impaired market.

Isolation confines a loss to the market where it occurred. It does not prevent the loss. Suppliers can lose funds in a bad-debt event, and no insurance fund exists beyond the market's own reserves.

## 9.10 Risk Parameter Design

Each market has its own risk configuration. The protocol enforces hard limits at creation:

| Parameter | Risk consideration | Protocol limit |
|---|---|---|
| LTV | Maximum borrowing capacity | 1 to 8,500 bps (85%) |
| Liquidation threshold | Collateralization boundary for liquidation | Above LTV, up to 10,000 bps |
| Liquidation bonus | Liquidator incentive and borrower collateral loss | 1 to 1,500 bps (15%) |
| Base rate | Starting borrow rate | Each rate at most 100,000 bps, sum at most 100,000 |
| Low utilization slope | Rate sensitivity below the kink | Same |
| High utilization slope | Rate sensitivity above the kink | Same |
| Utilization kink | Where the rate slope changes | Above 0 and below 10,000 bps |
| Reserve factor | Share of interest sent to reserves | At most 5,000 bps (50%) |
| Maximum price age | Permitted oracle price and report age | Greater than 0 blocks |
| Maximum price jump | Largest move from the last accepted price | 1 to 10,000 bps |
| Minimum debt | Smallest borrowing position | Greater than 0 |
| Oracle quorum | Fresh reporter observations required | 1 to 32 |

The threshold and bonus must also satisfy: threshold × (10,000 + bonus) must not exceed 10,000². These limits stop clearly unsafe settings. They do not make any particular setting safe.

Choose parameters from the collateral's volatility, liquidity and oracle quality. Do not copy values from test fixtures or demonstrations into production. No single configuration suits every asset. Parameters are fixed when the market is created.

## 9.11 Current Limitations

Cribb is experimental and under active development. Important limitations include:

- Deployment is limited to the Gno.land Onyx testnet.
- The protocol has not had an independent security audit.
- The oracle is reporter-based, with a single administrator controlling the reporter registry.
- GnoSwap integration is planned, not live.
- Liquidation behaviour needs further dedicated verification, and there is no liquidation preview.
- The GRC20 registry integration was tested locally. Its behaviour against the registry on Onyx should be confirmed.
- External collateral tokens add risk the protocol cannot control.
- Market liquidity depends on suppliers taking part.
- Frontend and wallet transaction flows need continued testing against a live wallet.
- Market parameters cannot be changed after creation.
- Testnet verification does not show production security.

Consider these limitations before interacting with any market.

## 9.12 User Risk Considerations

### For Suppliers

Before supplying GNOT, consider:

- The collateral asset the market accepts.
- The market's risk parameters.
- Available liquidity and utilization.
- Oracle reliability and availability.
- Bad-debt exposure: suppliers share any loss that reserves cannot cover.
- Smart contract and protocol risk.
- Delayed withdrawals or losses.

### For Borrowers

Before borrowing, consider:

- The value and volatility of your collateral.
- The market's LTV and liquidation threshold, and how little room there is between them.
- Variable borrowing rates.
- The oracle: if it fails, you cannot withdraw collateral.
- The collateral you can lose in liquidation, including the bonus.
- Your ability to repay if conditions change.

### For Market Creators

Before launching a market, consider:

- Whether the collateral asset is appropriate, and whether its token behaves safely.
- Whether reliable pricing exists and enough reporters are registered to meet your quorum.
- Whether the parameters suit the asset, given that they cannot be changed afterwards.
- Whether the market can attract liquidity.
- Whether users will understand the asset's risks.

## 9.13 Security and Risk Disclaimer

Cribb's risk controls are meant to reduce exposure to known lending risks. They do not remove smart contract vulnerabilities, oracle failures, market manipulation, liquidity shortages or unexpected network behaviour.

Cribb is deployed on the Gno.land Onyx testnet and has not had an independent security audit.

Do not deposit real funds or treat testnet behaviour as evidence of production readiness.

## 9.14 Summary

Cribb's risk framework combines isolated market accounting, collateralization limits, utilization-based rates, oracle validation, liquidation and a defined bad-debt write-off.

Its effectiveness depends on correct implementation, careful configuration, reliable external dependencies and further testing. Suppliers, borrowers and market creators should assess each market on its own, knowing that participation carries financial and technical risk.
