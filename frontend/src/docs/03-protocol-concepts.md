# 03 — Protocol Concepts

## 3.1 Lending Markets Explained

A lending market is an independent pool that connects liquidity providers with borrowers.

In Cribb, each market is configured around a specific registered GRC20 collateral token. The market accepts native GNOT from lenders and makes available liquidity accessible to eligible borrowers who deposit that market's collateral asset.

Every market has its own configuration and accounting state. This allows different collateral assets to operate under different risk parameters instead of sharing one global lending pool.

A market generally tracks:

- Its unique market ID and collateral token path.
- The market creator.
- Risk configuration.
- Total supplied GNOT and supply shares.
- Total borrowed GNOT and debt shares.
- Available liquidity and cash.
- Accumulated reserves.
- Deposited collateral.
- Oracle state and price information.
- Market pause status.

Market creation and liquidity provision are separate activities. Creating a market establishes its configuration; it does not automatically provide GNOT liquidity. Likewise, a user can supply liquidity to an existing market without being its creator.

## 3.2 Isolated Market Architecture

Cribb uses isolated markets rather than one shared collateral pool.

Each market maintains independent financial accounting, collateral exposure, risk parameters, and oracle configuration. A problem affecting one collateral market is therefore not intended to automatically become a direct accounting liability of every other market.

For example, imagine two markets:

- Market A accepts GRC20 Token A as collateral.
- Market B accepts GRC20 Token B as collateral.

Both markets use GNOT as their borrowing asset, but their collateral positions and market-level accounting remain separate.

This separation helps contain collateral-specific risks. It does not eliminate every possible form of contagion. Shared dependencies, protocol-level defects, oracle infrastructure, network conditions, and broader GNOT liquidity conditions can still affect multiple markets.

Isolation is a risk-management design choice, not a guarantee of safety.

## 3.3 GNOT Liquidity

GNOT is the native asset supplied by lenders and borrowed by users in Cribb markets.

Lenders deposit GNOT into a selected market. The protocol records their contribution through supply shares, which represent their proportional claim on the market's lending assets.

Borrowers can access available GNOT when they satisfy the market's collateral requirements and the market has sufficient liquidity.

The amount supplied is not necessarily the amount immediately available for withdrawal. Borrowed assets are no longer sitting in the market's available cash balance.

A market therefore distinguishes between:

- **Total supplied assets:** The accounting value of lender assets.
- **Total borrowed assets:** The outstanding borrowing balance.
- **Cash:** GNOT held by the market.
- **Available liquidity:** Cash available for new borrowing or withdrawals, subject to protocol rules.
- **Reserves:** The portion of market value accounted for as protocol reserves.

A market with substantial supplied assets may still have limited available liquidity if much of its GNOT has been borrowed.

## 3.4 GRC20 Collateral

GRC20 is the token standard used for collateral assets in Cribb.

Each market identifies a specific registered GRC20 token path. Users deposit that token into the market to support their borrowing positions.

Before a collateral asset can be used, it must satisfy the protocol's token integration requirements, including registry resolution and decimal compatibility.

Cribb's GRC20 adapter handles the token interactions required by the lending engine, including balance checks and transfers.

Collateral is tracked separately for each user and market. Depositing collateral does not itself create debt; it establishes the collateral position that can support a future GNOT borrow.

**Important:** A token being technically compatible with GRC20 does not automatically make it a suitable collateral asset. Token liquidity, price reliability, transfer behavior, issuer controls, and market risk must all be considered.

## 3.5 Supply and Borrowing

Cribb supports two distinct financial roles.

**Lenders** supply GNOT to a market and receive supply shares representing their proportional claim on the supplied assets.

**Borrowers** deposit the market's configured GRC20 collateral and borrow GNOT against that collateral, subject to the market's risk parameters and available liquidity.

The protocol uses shares to represent claims and debt rather than relying only on fixed token balances.

As interest accrues, the asset value represented by shares can change. This allows the protocol to account for lender earnings and borrower obligations over time.

A simplified lending lifecycle is:

1. A market is created with its collateral token and risk configuration.
2. Lenders supply GNOT.
3. A borrower deposits the required GRC20 collateral.
4. The borrower requests GNOT.
5. The protocol checks liquidity, oracle availability, and collateral limits.
6. Interest accrues according to the market's rate model.
7. The borrower repays the outstanding debt.
8. Collateral can be withdrawn when the position satisfies the protocol's requirements.

## 3.6 Collateralization and Loan-to-Value (LTV)

Loan-to-value (LTV) measures the maximum borrowing amount relative to the value of deposited collateral.

For Cribb, the market's configured LTV determines the borrowing limit.

A simplified representation is:

**Maximum borrowing capacity = Collateral value × LTV**

For example, if collateral is valued at 100 GNOT and a market has an LTV of 70%, the theoretical borrowing limit is 70 GNOT.

The actual borrowing amount can be lower because of existing debt, market liquidity, accrued interest, minimum debt requirements, or other protocol checks.

Cribb expresses its LTV configuration in basis points (BPS).

- 10,000 BPS = 100%
- 7,000 BPS = 70%
- 5,000 BPS = 50%

LTV is a borrowing limit, not a guarantee that a position will remain safe. Collateral prices can change, and debt can increase as interest accrues.

## 3.7 Liquidation and Position Health

Liquidation is a risk-control mechanism designed to address positions whose collateral value is no longer sufficient relative to their outstanding debt.

Cribb distinguishes between the LTV used to limit borrowing and the liquidation threshold used to determine when a position becomes eligible for liquidation.

A position's health depends on factors including:

- Its deposited collateral amount.
- The current usable oracle price.
- The market's liquidation threshold.
- Outstanding debt, including accrued interest.

A simplified health-factor interpretation is:

**Health factor = Liquidation-adjusted collateral value ÷ Outstanding debt**

A health factor above 1 indicates that the position is above the liquidation boundary under the current inputs. A value below 1 indicates that the position has crossed that boundary.

When a position becomes liquidatable, the protocol's liquidation operation can repay eligible debt in exchange for collateral, subject to the market's liquidation rules and configured bonus.

The liquidation bonus is an incentive parameter intended to compensate liquidators for taking on the work and risk of liquidating an unhealthy position.

Cribb's implementation includes liquidation logic and development tests for partial liquidation, liquidation bounds, insufficient collateral, and related scenarios. These tests are not a substitute for an independent security review or proof of production readiness. Liquidation behavior remains an area requiring further verification.

## 3.8 Interest Rate Model

Cribb uses a market-specific, utilization-based interest rate model.

The borrowing rate is influenced by how much of a market's supplied liquidity is being used. The model is configured using:

- **Base rate:** The starting borrowing rate.
- **Low-utilization slope:** How the rate changes below the utilization kink.
- **High-utilization slope:** How the rate changes above the kink.
- **Kink:** The utilization point where the model transitions to its steeper rate segment.

The general design is intended to keep borrowing costs more moderate at lower utilization and increase the cost of borrowing as liquidity becomes scarce.

Higher borrowing rates at high utilization can discourage additional borrowing and encourage repayment, helping preserve liquidity for lenders.

The actual rate depends on the market's configuration and current utilization. It should not be interpreted as a fixed interest rate or a guaranteed lender return.

## 3.9 Market Utilization

Utilization measures how much of a market's supplied lending assets are currently borrowed.

A simplified representation is:

**Utilization = Total borrowed assets ÷ Total supplied assets**

For example, if a market has 800 GNOT supplied and 400 GNOT borrowed, utilization is 50%.

Utilization is important because it influences the interest rate model and provides an indication of available lending capacity.

- **Low utilization:** A relatively small portion of supplied assets is borrowed.
- **High utilization:** A larger portion of supplied assets is borrowed, leaving less liquidity available.
- **Full or near-full utilization:** New borrowing and lender withdrawals may become constrained by available cash.

Utilization can change when users supply, borrow, repay, withdraw, or when interest accrues.

## 3.10 Reserves and Accounting

Cribb tracks market assets, liabilities, shares, and reserves independently for each market.

Supply shares represent lender claims on market assets. Debt shares represent borrower obligations. The protocol converts between shares and asset amounts using the market's accounting state.

Interest accrual increases outstanding debt over time. The interest-rate model and reserve factor determine how the resulting interest is accounted for.

The reserve factor is a market configuration parameter that determines the portion of accrued interest allocated to reserves.

Reserves are important because they can provide an accounting buffer against losses. They are not an unlimited guarantee against bad debt.

Cribb also tracks values such as total cash, available liquidity, total reserves, bad debt, and reserve absorption. These values help describe the market's financial condition.

The protocol's accounting is designed to preserve consistency between internal records and actual native-asset balances. A raw GNOT balance change should not automatically be interpreted as a change in lender share value.

## 3.11 Oracle Pricing

Cribb uses oracle-reported collateral prices to evaluate borrowing capacity and position health.

The oracle system accepts price submissions from authorized reporters. Market configuration includes a minimum oracle quorum and price validation parameters.

The protocol uses fresh eligible reports to determine a usable market price. Its implementation includes median-based price aggregation and checks relating to price freshness and abnormal price movement.

Oracle data is important because the protocol cannot safely determine collateral value from token balances alone.

If the oracle cannot provide a usable price, operations that depend on price-based risk calculations may be restricted.

Oracle pricing introduces its own risks, including inaccurate reports, compromised reporters, insufficient quorum, stale information, and market manipulation. These risks are discussed in the [Oracle System] and [Risk Framework] sections.

## 3.12 Risk Parameters

Every Cribb market is created with its own risk configuration.

The configuration determines how the market evaluates collateral, borrowing limits, liquidation eligibility, interest rates, reserves, and oracle reliability.

The current configuration includes:

| Parameter | Purpose |
|---|---|
| `ltvBps` | Maximum borrowing ratio against collateral value |
| `liquidationThresholdBps` | Collateral ratio used to determine liquidation eligibility |
| `liquidationBonusBps` | Additional collateral incentive for liquidators |
| `baseRateBps` | Base borrowing rate |
| `slopeLowBps` | Interest-rate slope below the utilization kink |
| `slopeHighBps` | Interest-rate slope above the utilization kink |
| `kinkBps` | Utilization point where the rate model changes slope |
| `reserveFactorBps` | Portion of interest allocated to reserves |
| `collateralDecimals` | Decimal precision of the collateral token |
| `maxPriceAgeBlocks` | Maximum permitted age of price data |
| `maxPriceJumpBps` | Price movement limit used by oracle validation |
| `minDebtAssets` | Minimum debt amount |
| `minOracleQuorum` | Minimum number of eligible reports required |

All BPS values use a denominator of 10,000. These settings are supplied during market creation and are not universal constants shared by every market.

The values shown in development fixtures and deployment examples are test configuration values, not recommended production settings.

Market creators should understand the consequences of their configuration. A permissive LTV, an unsuitable liquidation threshold, or an unreliable collateral oracle can expose lenders and borrowers to significant losses.

## 3.13 Putting the Concepts Together

Consider a user interacting with a Cribb market:

1. The user selects a market configured for a registered GRC20 collateral asset.
2. The user deposits that asset as collateral.
3. The protocol obtains a usable oracle price.
4. The market calculates the user's borrowing capacity using its LTV.
5. The user borrows GNOT, provided sufficient liquidity is available.
6. The protocol records the borrower's debt shares.
7. Interest accrues according to utilization and the market's interest-rate model.
8. If collateral value falls or debt grows enough to cross the liquidation threshold, the position may become eligible for liquidation.
9. The borrower can repay debt to reduce the outstanding obligation and restore the ability to withdraw collateral.

This lifecycle connects the market's financial accounting, collateral adapter, oracle system, interest model, and risk controls.

## 3.14 Important Distinctions

A few distinctions are particularly important when using Cribb:

- **Market creation is not liquidity provision.** A market can exist without having GNOT available to borrow.
- **Collateral value is not the same as borrowing capacity.** LTV limits how much of that value can support debt.
- **LTV is not the liquidation threshold.** They serve different risk-control purposes.
- **Supplied assets are not all immediately withdrawable.** Borrowed liquidity may be unavailable until borrowers repay.
- **A displayed oracle price is not automatically usable.** Freshness, quorum, and validation conditions matter.
- **Interest rates are variable.** Utilization and market configuration influence borrowing costs.
- **Isolation is not immunity.** Separate markets still depend on shared infrastructure and the broader Gno ecosystem.

## 3.15 Current Implementation Notes

The protocol's current implementation includes market-specific risk configuration, supply and debt shares, utilization-based interest accrual, oracle reporter management, price freshness checks, price movement validation, and liquidation operations.

Development tests cover important accounting and risk scenarios, including interest accrual, partial repayment, withdrawal constraints, partial liquidation, bad debt, reserve absorption, and cross-market isolation.

These capabilities should be understood in the context of the current experimental Onyx testnet deployment. They do not establish that the protocol has been independently audited or is ready for real funds.

For implementation-level details, consult:

- **[Protocol Architecture]** for the package and realm design.
- **[Oracle System]** for reporter permissions, quorum, and price validation.
- **[Risk Framework]** for risk assumptions and failure scenarios.
- **[Smart Contract Reference]** for public operations and data structures.
- **[Testing and Verification]** for the scope and limitations of development tests.

## 3.16 Summary

Cribb combines isolated GNOT lending markets with GRC20 collateral, share-based accounting, utilization-sensitive interest rates, and oracle-driven risk controls.

Understanding these concepts is essential before supplying liquidity, creating a market, or borrowing GNOT.

Cribb is experimental software deployed on Gno.land Onyx testnet. Users should not treat testnet functionality, development tests, or configured risk parameters as evidence of audited security or guaranteed financial outcomes.
