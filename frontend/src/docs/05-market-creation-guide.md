# 05 — Market Creation Guide

## 5.1 Who Can Create a Market?

Cribb is designed around permissionless market creation. Eligible users can create isolated lending markets without requiring approval from a central market administrator.

A market creator selects a supported GRC20 collateral asset and configures the market's risk and interest-rate parameters.

Creating a market does not automatically provide liquidity. A newly created market may exist without any GNOT available for borrowing until lenders supply liquidity.

Market creation is subject to the protocol's validation rules, including collateral asset registration, configuration constraints, and oracle requirements.

## 5.2 Supported Collateral Assets

Cribb markets use registered GRC20 tokens as collateral, while native GNOT serves as the borrowing and lending asset.

A collateral asset must satisfy the protocol's integration requirements and be recognized by the relevant Gno.land token registry.

Before creating a market, users should verify:

- The token's registered GRC20 identity and package path.
- Its decimal precision.
- Whether the token is supported by the protocol's collateral integration.
- Whether a usable and sufficiently reliable oracle price is available.
- Whether the asset's liquidity and market characteristics justify accepting it as collateral.

A token being registered on Gno.land does not automatically mean it is supported or suitable as collateral on Cribb.

Collateral asset support and oracle availability are separate requirements. A token may be technically compatible with the GRC20 standard but still lack a reliable price feed.

## 5.3 Market Configuration

Each market is created with its own configuration. These parameters determine how much users can borrow against deposited collateral, when positions become eligible for liquidation, how interest accrues, and how protocol reserves are collected.

Market configuration is established at creation and should be treated as a critical risk decision.

The current market creation interface exposes the following configuration fields:

| Parameter | Description |
|---|---|
| Collateral token key | Identifies the registered GRC20 collateral asset |
| Loan-to-value (LTV) | Maximum borrowing capacity relative to collateral value |
| Liquidation threshold | Collateralization boundary at which a position may become eligible for liquidation |
| Liquidation bonus | Incentive applied to collateral acquired through liquidation |
| Base interest rate | Starting borrowing rate |
| Low utilization slope | Interest-rate increase below the utilization kink |
| High utilization slope | Interest-rate increase above the utilization kink |
| Utilization kink | Utilization level where the interest-rate model changes slope |
| Reserve factor | Portion of interest allocated to protocol reserves |
| Collateral decimals | Decimal precision used when interpreting collateral amounts |
| Maximum price age | Maximum permitted oracle price age, measured in blocks |
| Maximum price jump | Configured limit on permitted price movement |
| Minimum debt | Minimum debt amount required for a borrowing position |
| Minimum oracle quorum | Minimum number of valid oracle reports required for pricing |

The exact accepted values and validation constraints are enforced by the deployed contract. Users should inspect the current application and contract implementation before configuring a market.

## 5.4 Risk Parameter Explanations

### Loan-to-Value (LTV)

LTV determines the maximum amount a borrower can initially borrow relative to the value of their collateral.

For example, an LTV of 70% means that collateral valued at 100 GNOT-equivalent units would permit up to 70 GNOT-equivalent units of borrowing, subject to available market liquidity and other protocol constraints.

Higher LTV values increase borrowing capacity but reduce the safety margin against collateral price declines.

### Liquidation Threshold

The liquidation threshold defines the collateralization boundary at which a position may become eligible for liquidation.

It is distinct from the maximum LTV. Keeping the liquidation threshold above the LTV creates a buffer between the maximum borrowing limit and the liquidation boundary.

A narrow gap between these parameters leaves borrowers with less room to absorb price movements.

### Liquidation Bonus

The liquidation bonus is an incentive intended to compensate liquidators for taking on the work and risk of liquidating an unhealthy position.

A larger bonus may improve liquidation incentives, but it also increases the amount of collateral a borrower can lose during liquidation.

The practical behaviour of liquidation must be evaluated against the deployed implementation and tested under realistic conditions.

### Base Interest Rate

The base rate defines the starting borrowing interest rate when market utilization is very low.

It provides a minimum rate component for the market's utilization-based interest-rate model.

### Low Utilization Slope

The low utilization slope controls how quickly the borrowing rate increases as utilization rises below the configured kink.

It helps the market respond to growing borrowing demand without immediately applying the steeper high-utilization rate increase.

### High Utilization Slope

The high utilization slope controls the rate increase above the utilization kink.

Its purpose is to make borrowing progressively more expensive as available liquidity becomes scarce, encouraging repayment and additional liquidity supply.

### Utilization Kink

The utilization kink marks the point where the interest-rate model transitions from the low-utilization slope to the high-utilization slope.

It is an important parameter in balancing borrowing demand and available liquidity.

### Reserve Factor

The reserve factor determines the portion of accrued interest allocated to protocol reserves rather than supplier earnings.

It influences the distribution of interest generated by borrowing activity.

### Collateral Decimals

Collateral decimals define the precision used to interpret token amounts.

This value must match the actual collateral token's decimal configuration. Incorrect precision can cause collateral values to be calculated incorrectly.

### Maximum Price Age

Maximum price age determines how old an oracle price report may be before it is considered too stale for use.

This parameter is measured in blocks. A stricter limit improves freshness requirements but may make markets less available when reporters are inactive or the network is experiencing delays.

### Maximum Price Jump

Maximum price jump defines a configured bound on permitted price movement between reports.

It is intended to help identify unusually large price changes. It does not guarantee that reported prices are accurate or protect against every form of oracle manipulation.

### Minimum Debt

Minimum debt establishes the minimum borrowing amount accepted by the market.

This helps prevent positions with extremely small debt balances, which may be economically inefficient to manage.

### Minimum Oracle Quorum

Minimum oracle quorum specifies the minimum number of valid reports required for an oracle price to be accepted.

A higher quorum can reduce dependence on a single reporter but may make price availability more difficult when reporters are unavailable.

## 5.5 Oracle Configuration

Every market depends on a usable collateral price to evaluate borrowing capacity and position health.

During market creation, the creator configures the minimum oracle quorum and price-validation constraints.

Before launching a market, verify that:

- The collateral asset has an available oracle price.
- The configured reporter quorum can realistically be met.
- Reported prices use the expected denomination and precision.
- Price freshness limits are appropriate for the asset and reporting environment.
- Price-jump limits do not unnecessarily prevent legitimate updates.

Cribb currently uses a reporter-based oracle design. Oracle correctness, reporter availability, and resistance to manipulation remain important trust assumptions.

GnoSwap oracle integration is planned but should not be considered a currently available feature.

## 5.6 Initial Market Setup

A typical market launch follows this sequence:

1. Identify an eligible registered GRC20 collateral asset.
2. Verify its token identity and decimal precision.
3. Confirm that the required oracle reporting configuration is available.
4. Define the market's LTV and liquidation threshold.
5. Configure the liquidation bonus.
6. Configure the base rate, interest-rate slopes, and utilization kink.
7. Set the reserve factor and minimum debt.
8. Configure oracle freshness, price-jump, and quorum constraints.
9. Submit the market creation transaction.
10. Verify that the market was successfully created and can be read from the realm.

The deployed realm exposes `CreateMarketSimple` as the public market creation entry point.

Market creation should be followed by verification of the resulting market state. A successful transaction alone should not be treated as proof that every market configuration is economically appropriate.

## 5.7 Supplying Liquidity After Creation

Market creation and liquidity provision are separate operations.

A market creator does not need to deposit GNOT simply to create a market. Likewise, any eligible lender can supply GNOT to an existing market without being its creator.

After creation, the market can begin receiving GNOT liquidity from suppliers.

Liquidity determines how much GNOT borrowers can actually access. A market with no supplied liquidity cannot satisfy borrowing requests, regardless of its collateral configuration.

Suppliers should understand that deposited liquidity is exposed to borrowing demand, withdrawal constraints, utilization, interest-rate behaviour, and protocol risks.

## 5.8 Market Creator Responsibilities

Permissionless creation gives users the ability to establish markets, but it does not remove the responsibilities associated with configuring them.

Market creators should:

- Select collateral assets carefully.
- Verify token identity and decimal precision.
- Choose conservative risk parameters appropriate to the collateral.
- Confirm oracle availability and reporting assumptions.
- Avoid configurations that depend on unrealistic liquidity or reporting conditions.
- Communicate relevant market risks to potential suppliers and borrowers.
- Monitor market behaviour and report suspected protocol issues.

Market creators should not imply that a market is endorsed, audited, or guaranteed safe simply because it can be created through Cribb.

## 5.9 Market Lifecycle

A Cribb market generally progresses through the following stages:

**1. Creation**

A user submits the market configuration. The realm validates the supplied parameters and creates the market if the requirements are satisfied.

**2. Liquidity Provision**

Lenders supply GNOT, increasing the liquidity available for borrowing.

**3. Collateral Deposit**

Borrowers deposit the market's supported GRC20 collateral asset.

**4. Borrowing**

Eligible borrowers request GNOT against their deposited collateral, subject to collateral limits, oracle pricing, debt constraints, and available liquidity.

**5. Interest Accrual**

Borrowing interest accrues according to the market's utilization-based interest-rate model.

**6. Repayment and Withdrawal**

Borrowers repay outstanding debt and may withdraw collateral when the resulting position satisfies the market's requirements. Suppliers may withdraw liquidity subject to available withdrawal liquidity and accounting constraints.

**7. Risk Management**

Market health depends on collateral values, oracle availability, utilization, liquidity, and the protocol's risk controls. Liquidation is intended to address eligible unhealthy positions, but its behaviour requires further verification.

## 5.10 Important Configuration Disclaimer

Any numerical configuration examples shown in deployment scripts, test fixtures, or demonstrations are illustrative test values. They are not recommended production parameters.

Cribb is experimental software deployed on the Gno.land Onyx testnet. Market creation and configuration have not undergone an independent security audit. Do not use real funds or assume that a market is safe because its creation transaction succeeds.

## 5.11 Summary

Cribb's permissionless market creation model allows users to establish isolated lending markets around eligible GRC20 collateral assets.

Each market has independent risk parameters, oracle configuration, liquidity accounting, and interest-rate behaviour. This gives market creators flexibility while making configuration quality and market-specific risk assessment essential.

Creating a market establishes the lending environment; supplying liquidity makes borrowing possible. Both operations are distinct parts of the market lifecycle.
