# 14 — Roadmap

## 14.1 Current Development Status

Cribb Finance is building the foundation for permissionless, isolated lending markets on Gno.land.

The current development focuses on the core lending infrastructure, Gno smart contract architecture, GNOT liquidity, GRC20 collateral, oracle-based pricing, and the frontend experience.

The protocol targets the Gno.land Onyx testnet for experimentation and verification. The project owner reports a testnet deployment, and the repository includes a deployment runbook.

The table below separates what exists in the source code today from what does not. It was checked against the realm, the pure package and the frontend source.

| Area | State in the source code |
|---|---|
| Isolated markets, permissionless market creation | Implemented (`CreateMarket`, `CreateMarketSimple`) |
| Supply, withdrawal, collateral, borrowing, repayment | Implemented |
| Liquidation | Implemented (`Liquidate`), still under verification |
| Interest accrual and reserve accounting | Implemented; reserves cannot yet be withdrawn |
| Reporter-based oracle with median, freshness, quorum and circuit breaker | Implemented; trust assumption remains |
| Administration (reporters, pause, oracle recovery, two-step admin handover) | Implemented, single admin key |
| GRC20 collateral adapter and JSON read-only views | Implemented |
| Frontend with Adena wallet, market list, market creation and market pages | Implemented |
| GnoSwap integration, token launch, intents, agents, SDK | No code exists; all are planned |
| Independent audit | Not completed |

Cribb remains under active development. Roadmap items represent planned improvements, not necessarily completed or currently available features.

## 14.2 Core Lending Infrastructure

The first development milestone establishes the fundamental lending system.

Key components include:

- Isolated lending market architecture
- Native GNOT liquidity
- GRC20 collateral support
- Market-specific risk configuration
- Supply and withdrawal operations
- Collateral deposits and withdrawals
- Borrowing and repayment
- Interest accrual and reserve accounting
- Oracle-based collateral valuation
- Liquidation of unhealthy positions
- Structured JSON read-only views

Continued work will focus on correctness, edge cases, and stronger verification of the complete lending lifecycle.

Gaps in the current code that are candidates for future work:

- A way to withdraw accumulated protocol reserves.
- Event emission (the realm currently keeps audit records only).
- Pagination for market listing.
- Repayment on behalf of another account.
- Measured gas costs for unbounded loops.
- A decision on whether to restrict collateral tokens with an allowlist.

## 14.3 Oracle Improvements

Reliable collateral valuation is essential to lending protocol security.

Planned improvements include:

- Stronger oracle validation
- Improved stale-price handling
- Better reporter availability and monitoring
- Expanded quorum and failure testing
- More comprehensive price manipulation protections
- Clearer oracle configuration and reporting interfaces
- A baseline for the first reported price, since the first price is currently accepted without one
- Guidance or enforcement for a minimum quorum, which can currently be as low as 1
- Multisig or timelock control over the administrator and reporter keys

The current oracle already provides a median price, staleness checks, a quorum requirement, a circuit breaker with administrator recovery, and an `OracleJSON` monitoring view. The items above build on that foundation; they do not replace it.

These improvements aim to make market pricing more reliable and transparent.

## 14.4 GnoSwap Integration

Cribb plans to explore integration with GnoSwap as an additional source of market pricing.

Potential capabilities include:

- Retrieving relevant asset prices
- Validating external price data
- Comparing external and reported prices
- Improving price availability
- Reducing reliance on a single reporting source

GnoSwap integration is planned. No GnoSwap code exists in the repository, and it should not be interpreted as a currently active feature.

## 14.5 Liquidation Improvements

Liquidation is a critical part of the protocol's risk framework.

Planned work includes:

- More comprehensive liquidation testing
- Improved position-health verification
- Stronger collateral and debt accounting checks
- Edge-case and rounding validation
- Better handling of insufficient collateral
- Expanded bad-debt scenario testing
- A read-only view that previews the collateral a liquidator would receive, so `minCollateralOut` can be set meaningfully instead of 0
- Handling for positions whose remaining collateral is worth too little to liquidate

Liquidation improvements will be treated as a security priority before any production deployment.

## 14.6 Unified Token Launch and Liquidity

Cribb's longer-term direction includes exploring a unified experience for token creation, liquidity, and lending market setup.

The objective is to reduce the steps required for a new asset to become usable within the Gno.land financial ecosystem.

Potential components include:

- Token launch workflows
- Initial liquidity provisioning
- Market creation
- Collateral configuration
- Oracle setup
- Liquidity discovery

This is a planned direction. No token-launch code exists in the repository, and it is not a currently available product.

## 14.7 Launch-to-Lending Experience

A future goal is to make the path from launching an asset to creating a lending market more accessible.

The intended experience could guide users through:

1. Creating or selecting a token.
2. Establishing initial liquidity.
3. Configuring collateral parameters.
4. Connecting a supported price source.
5. Creating an isolated lending market.
6. Inviting lenders and borrowers.

The aim is to make on-chain credit infrastructure easier to access without removing the need for careful risk configuration.

## 14.8 Intent-Based Interactions

Cribb plans to explore intent-based interactions that simplify complex DeFi operations.

Rather than requiring users to understand every individual transaction, future interfaces could let users express desired outcomes.

Potential examples include:

- Supplying liquidity to a selected market
- Borrowing within a specified collateral limit
- Repaying outstanding debt
- Managing collateral positions
- Comparing market conditions

No intent-based features exist in the current code. Any future intent system must preserve user control, clearly disclose transaction effects, and require authorization before execution.

## 14.9 User-Authorized Agentic DeFi

Another long-term direction is exploring user-authorized agents that can assist with DeFi activities.

Potential capabilities include:

- Monitoring market conditions
- Tracking collateral health
- Identifying changes in borrowing costs
- Suggesting risk-management actions
- Preparing transactions for user approval
- Executing explicitly authorized actions within user-defined limits

No agent features exist in the current code. Agentic features must operate within transparent permissions and user-defined constraints. Autonomous execution should never imply unrestricted access to user funds.

## 14.10 SDK and Developer Ecosystem

Cribb aims to support developers building applications and services on top of its lending infrastructure.

The repository currently provides the frontend's own query and transaction code, a documented ABI (`frontend/docs/ABI.md`) and the Developer Integration documentation. There is no published SDK package. Future developer resources may include:

- A dedicated integration SDK
- Typed market and position interfaces
- Reusable Gno interaction helpers
- Standardized market data access
- Integration examples
- Developer documentation
- Tools for market discovery and analytics

The objective is to make Cribb easier to integrate into wallets, dashboards, analytics platforms, and other Gno.land applications.

## 14.11 Independent Audit

Independent security review is a prerequisite in Cribb's path toward production readiness.

Planned work includes:

- Expanding security-focused tests
- Completing liquidation verification
- Reviewing oracle assumptions
- Reviewing market accounting and isolation
- Commissioning an independent audit
- Resolving identified vulnerabilities
- Revalidating critical fixes

An independent audit has not yet been completed. Planned items should be read as direction, not as commitments with dates.

## 14.12 Long-Term Vision

Cribb's long-term vision is to become a permissionless credit layer for the Gno.land ecosystem.

By combining isolated lending markets, native GNOT liquidity, GRC20 collateral, and developer-accessible infrastructure, Cribb aims to make on-chain credit more accessible to assets and communities across Gno.land.

The broader ambition is an ecosystem where launching an asset, establishing liquidity, creating lending markets, and accessing credit can become connected parts of a unified financial experience.

Cribb is being built toward that vision incrementally, with protocol correctness, user control, and security taking priority over feature expansion.

---

**Related documentation:** Introduction · Protocol Concepts · Oracle System · Risk Framework · Developer Integration

## Oracle automation status

- Implemented, not deployed: GnoSwap TWAP updater (`updater/`).
- Planned: on-chain caps on market oracle parameters, a source observation timestamp, independent reporters.
