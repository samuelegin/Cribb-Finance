# 06 — Protocol Architecture

## 6.1 System Overview

Cribb Finance is built as a Gno.land-native lending protocol. Its architecture separates reusable financial logic from persistent on-chain state and user-facing application functionality.

The protocol is organized around two primary Gno components:

- **Pure package:** Contains reusable financial types, calculations, validation logic, and protocol rules.
- **Persistent realm:** Manages market state, user operations, transaction execution, and persistent accounting.

The frontend provides the interface through which users connect their wallets, inspect markets, and submit transactions to the realm.

At a high level, the system consists of:

1. A pure package containing core lending logic.
2. A persistent realm containing market and user state.
3. GRC20 collateral integration.
4. A reporter-based oracle system.
5. Read-only JSON views for application data.
6. A React frontend with Adena wallet integration.

This separation is intended to keep financial calculations reusable while ensuring that state-changing operations are performed through the persistent realm.

## 6.2 Gno Package and Realm Architecture

Gno.land distinguishes between packages and realms.

Packages provide reusable code and can expose functions and types to other packages. Realms provide persistent state and execution contexts for application-specific operations.

Cribb uses this distinction to separate protocol logic from the stateful lending application.

The package contains logic that can be tested independently of the persistent realm. The realm uses that logic while managing actual markets, balances, positions, and accounting.

This architecture reduces unnecessary coupling between financial calculations and persistent application state.

## 6.3 Pure Package (`p/.../cribb`)

The pure package is deployed at:

`gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

It contains reusable protocol types and financial logic.

Its responsibilities include:

- Defining protocol data structures.
- Representing market configuration and risk parameters.
- Supporting financial calculations.
- Validating protocol-level values and relationships.
- Providing reusable logic for interest rates and market accounting.
- Supporting consistent calculations across market operations.

The pure package is designed to keep calculations and rules separate from the realm's persistent storage.

Because it does not serve as the primary persistent market-state container, users should not treat it as the location where live lending positions are stored.

## 6.4 Persistent Realm (`r/.../cribb`)

The persistent realm is deployed at:

`gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

Realm address:

`g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2`

The realm is the stateful execution layer of Cribb.

It manages persistent protocol data and exposes operations that allow users to create markets, supply liquidity, deposit collateral, borrow, repay, and withdraw assets.

Its responsibilities include:

- Creating and maintaining lending markets.
- Tracking supplied liquidity and market accounting.
- Recording borrower collateral and debt positions.
- Applying market-specific risk configuration.
- Managing oracle reports and pricing state.
- Enforcing protocol validation during state-changing operations.
- Providing read-only data for frontend consumption.

The realm is the primary on-chain interaction point for the Cribb application.

## 6.5 Contract Entry Points

The realm exposes operations for the core lending lifecycle.

The current internal engine operations include:

| Operation | Purpose |
|---|---|
| `createMarket` | Creates a market with its configuration |
| `supply` | Adds GNOT liquidity to a market |
| `withdraw` | Withdraws supplied liquidity |
| `depositCollateral` | Deposits GRC20 collateral |
| `withdrawCollateral` | Withdraws eligible collateral |
| `borrow` | Borrows GNOT against collateral |
| `repay` | Repays outstanding borrowing |
| `liquidate` | Executes a liquidation operation |
| `setPaused` | Controls a protocol pause operation |

These names describe internal engine operations. The realm's externally callable wrappers and their exact argument formats should be taken from the deployed realm source and public contract reference.

The public market creation entry point is `CreateMarketSimple`.

Users should interact through the realm's supported public entry points rather than assuming that internal engine functions are directly callable.

## 6.6 State Management

Cribb stores market and user information in persistent realm state.

The state model is organized around individual lending markets. Each market maintains its own accounting and configuration rather than relying on one shared pool for every collateral asset.

Relevant state includes:

- Market identifiers and collateral asset information.
- Market risk and interest-rate configuration.
- Supplied liquidity and supplier accounting.
- Borrowed liquidity and borrower debt accounting.
- Collateral balances and user positions.
- Market utilization and interest accrual information.
- Reserve accounting.
- Oracle reporting and price-validation state.

State-changing operations update the relevant market and user records through realm execution.

This makes the realm the source of truth for protocol state. Frontend balances, market summaries, and position displays should be derived from realm data rather than treated as independent authoritative records.

## 6.7 Financial Accounting

Cribb maintains accounting at the market level.

Each market tracks the relationship between supplied liquidity, outstanding borrowing, accrued interest, and protocol reserves.

The protocol uses supply and debt accounting to represent user claims and obligations.

### Supply Accounting

When a user supplies GNOT, the market records the supplied value and credits the supplier according to the protocol's supply accounting model.

Supplier withdrawals are subject to the user's recorded claim and the market's available liquidity.

### Debt Accounting

When a user borrows GNOT, the market records the resulting debt.

Debt accounting reflects borrowing activity and interest accrual. Repayment reduces the outstanding debt according to the realm's accounting rules.

### Interest Accrual

Interest is calculated using the market's utilization-based interest-rate model.

As utilization increases, borrowing rates adjust according to the market's configured base rate, slopes, and utilization kink.

### Reserve Accounting

A configured reserve factor determines the portion of interest allocated to protocol reserves.

The remainder contributes to supplier earnings under the protocol's accounting model.

The exact rounding, share conversion, and accrual mechanics are implementation-specific and should be understood from the pure package and realm source.

## 6.8 GRC20 Adapter

Cribb uses GRC20 assets as market collateral.

The GRC20 integration allows the realm to interact with supported collateral tokens while keeping GNOT as the native lending and borrowing asset.

The collateral integration is responsible for supporting operations such as:

- Identifying the collateral token.
- Handling collateral deposits.
- Handling eligible collateral withdrawals.
- Interacting with the token's transfer and balance mechanisms.
- Accounting for collateral amounts using the correct decimal precision.

A token's compliance with the GRC20 standard does not automatically establish that it is supported by Cribb. Token registration, compatibility, and oracle availability must also be considered.

External token contracts introduce their own assumptions and risks. Cribb's security depends partly on the behaviour of the collateral assets it integrates.

## 6.9 Oracle Architecture

Cribb currently uses a reporter-based oracle design.

Oracle reports provide collateral pricing information used in market risk calculations.

The oracle system includes:

- Reporter-based price submission.
- A minimum reporter quorum.
- Price precision and denomination requirements.
- Price freshness validation.
- Configured price-jump validation.
- Market-specific oracle state.

The realm uses oracle information when evaluating collateral values and borrowing constraints.

Oracle availability and correctness are critical to the protocol. Incorrect, delayed, manipulated, or unavailable prices can affect borrowing and position-health calculations.

GnoSwap integration is planned as a future oracle improvement. It is not part of the currently available live oracle system.

## 6.10 JSON Read-Only Views

Cribb exposes read-only JSON views to make protocol data accessible to frontend applications and external integrations.

These views allow applications to inspect market and oracle information without needing to reproduce the protocol's internal accounting logic.

The deployment includes read-only query methods such as:

- `MarketCount()` — retrieves the number of markets.
- `MarketJSON(id, height)` — retrieves a market's JSON representation.
- `OracleJSON(id, height)` — retrieves a market's oracle information.

The exact JSON schema should be treated as part of the integration interface. Applications should parse returned fields according to their declared types rather than silently substituting defaults when required fields are missing.

In particular, large integer values should retain their exact precision. Applications should avoid converting financial quantities into JavaScript floating-point numbers when doing so could introduce rounding errors.

Read-only views are useful for displaying market data, but they do not replace on-chain validation during transactions.

## 6.11 Frontend Architecture

The Cribb frontend is built with React and Vite.

It provides the user-facing application for interacting with the Gno.land realm.

Its main responsibilities include:

- Connecting to the user's Adena wallet.
- Displaying lending markets.
- Reading market and oracle information.
- Displaying supplier and borrower positions.
- Collecting transaction inputs.
- Preparing and submitting supported realm transactions.
- Displaying transaction outcomes and relevant errors.

The frontend communicates with the configured Gno.land network and uses the deployed realm as the protocol interaction layer.

The frontend is not the source of truth for lending balances, collateral eligibility, debt, or market configuration. Those values must be validated by the realm.

Wallet connectivity and transaction submission also depend on the wallet, network configuration, and the availability of the underlying Gno.land RPC endpoint.

## 6.12 Transaction Flow

A typical user transaction follows this sequence:

1. The user selects an operation in the Cribb frontend.
2. The frontend collects the required inputs.
3. The application prepares the appropriate realm transaction.
4. The user reviews and authorizes the transaction through Adena.
5. The transaction is submitted to the configured Gno.land network.
6. The realm executes the relevant public entry point.
7. Protocol validation and state updates are performed.
8. The frontend retrieves updated read-only data and displays the resulting state.

The exact transaction format and wallet interaction depend on the operation being performed.

A transaction being submitted does not necessarily mean it has succeeded. The application should distinguish between pending, successful, and failed transaction states based on the available transaction information.

## 6.13 Isolation Boundaries

Cribb uses isolated markets to separate the financial accounting and risk configuration associated with different collateral assets.

Each market maintains independent:

- Collateral asset configuration.
- Supplied liquidity accounting.
- Borrowing and debt accounting.
- Risk parameters.
- Interest-rate configuration.
- Reserve accounting.
- Oracle state.

The purpose of this design is to prevent direct sharing of market liquidity and risk accounting across unrelated collateral markets.

However, market isolation does not guarantee complete protection from systemic risk.

Markets may still share dependencies such as the underlying Gno.land network, realm implementation, wallet infrastructure, oracle reporters, and external token contracts.

A vulnerability in shared protocol code, an oracle failure, or a network-level issue may affect multiple markets.

## 6.14 Trust Assumptions

Cribb depends on several external and internal components.

Users should understand the following trust assumptions:

**Gno.land network**

Protocol operations depend on the availability and correct execution of the Gno.land network.

**Realm implementation**

The lending system depends on the correctness of the deployed realm and its associated pure package.

**Collateral token contracts**

The protocol assumes that supported GRC20 token contracts behave according to their expected interfaces and token semantics.

**Oracle reporters**

The reporter-based oracle system depends on valid reporting, sufficient reporter availability, and reliable price information.

**Wallet infrastructure**

Users rely on their connected wallet to authorize transactions and protect their signing credentials.

**Frontend and RPC infrastructure**

The frontend and RPC endpoint provide access to protocol data and transaction submission. Their availability does not independently establish the correctness of on-chain state.

Cribb has not undergone an independent security audit. These trust assumptions should be considered before interacting with the testnet deployment.

## 6.15 Summary

Cribb's architecture separates reusable financial logic, persistent lending state, external asset integration, oracle pricing, and frontend interaction.

The pure package provides reusable protocol logic, while the persistent realm manages markets, user positions, accounting, and state-changing operations.

The frontend provides access to this infrastructure, but the realm remains the authoritative source of protocol state.

This architecture forms the foundation for Cribb's isolated lending model on Gno.land.
