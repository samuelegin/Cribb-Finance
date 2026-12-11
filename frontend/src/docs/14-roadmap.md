# 14 — Roadmap

## 14.1 Current Status

Cribb Finance is deployed on the Gno.land Onyx testnet (`onyx-1`). It is a permissionless, isolated lending protocol: users can create markets for eligible GRC20 collateral assets, supply native GNOT, deposit collateral, borrow GNOT, repay and withdraw.

The core lending experience exists. The project is **experimental, unaudited and not production-ready.** Do not use real funds.

The table separates what exists in the repository from what does not. It was checked against the realm, the pure package, the oracle services and the frontend source.

| Area | State |
|---|---|
| Isolated markets, permissionless market creation | Implemented (`CreateMarket`, `CreateMarketSimple`) |
| Supply, withdrawal, collateral, borrowing, repayment | Implemented |
| Liquidation | Implemented (`Liquidate`); still under verification |
| Interest accrual and reserve accounting | Implemented; reserves cannot yet be withdrawn |
| Reporter-based oracle (median, freshness, quorum, circuit breaker) | Implemented; trust assumption remains |
| Administration (reporters, pause, oracle recovery, two-step admin handover) | Implemented; single admin key |
| GRC20 collateral adapter and JSON read-only views | Implemented |
| Frontend (Adena wallet, market list, market creation, market pages) | Implemented |
| Controlled demo oracle (`controlled-oracle/`, Railway cron) | Implemented as a **team-controlled demo**, not a production oracle |
| GnoSwap TWAP updater (`updater/`) | Code and unit tests exist; automated publishing disabled; not verified as a working live Onyx oracle |
| Intent-based interface, AI assistant, AI agents, SDK, token launch | **Not implemented. All planned.** |
| Independent audit | Not completed |

Roadmap items describe direction, not commitments. No delivery dates are given. Nothing under "Planned" should be read as available.

## 14.2 The Current Demo Oracle

The active hackathon demonstration uses the `controlled-oracle/` service.

What it does:

- Publishes prices **selected by the Cribb team** through the realm's normal `SubmitPrice` reporter mechanism.
- Runs as a Railway cron job every five minutes (`railway.json`).
- Reads prices from `controlled-oracle/prices.json`, with an optional Railway `PRICES_JSON` variable that overrides the file.
- Supports `fixed` mode (publish exactly the configured price) and `wobble` mode (a small random variation, at most ±500 bps).
- Moves toward large target changes in steps below the market's price-jump limit, so the circuit breaker does not trip. A large crash or spike takes several runs.
- Reuses the RPC reader and signer from `updater/`.
- Supports `DRY_RUN`, which is on unless set to exactly `false`.
- Refuses to run unless `CHAIN_ID` is `onyx-1` or `dev`.

The frontend states the price source explicitly: *"Demo oracle — prices are set by the Cribb team, not derived from a market."*

**Important:** this is not a decentralized, autonomous, market-derived or production oracle, and it does not make Cribb safe for real funds.

### Why Railway is used

Railway is the current hosting and scheduling choice for the hackathon demo. It is not a protocol dependency and not the final oracle architecture.

- The oracle must run independently of a user's browser.
- It needs scheduled execution, currently every five minutes.
- It needs access to Onyx RPC and a dedicated reporter wallet.
- It lets the demo keep publishing predictable prices without a developer manually running a local script.
- Environment variables let demo prices and credentials be configured without committing secrets or repeatedly editing source.

The reporter mnemonic is a Railway secret. It must never appear in documentation, source code or examples.

### Limitations and transparency

- Prices are selected and controlled by the Cribb team.
- The feed is for a controlled testnet demonstration, not reliable market price discovery.
- A controlled reporter with a quorum of one is a centralization and trust assumption. Whoever holds the reporter key sets every price.
- The service depends on Railway availability, cron execution, Onyx RPC availability and funding of the reporter wallet.
- **Job execution, transaction confirmation and on-chain acceptance are three different things.** A successful Railway run does not by itself prove a price was accepted. The job logs a readback after each submission (new price, usable flag, tripped flag), and the authoritative check is the market's on-chain oracle state.
- A tripped circuit breaker needs administrator recovery (`RecoverOracle`).
- The old GnoSwap TWAP updater in `updater/` is retained but is not the active demo oracle.
- The autonomous GnoSwap TWAP implementation has not been verified as a working live Onyx oracle.

## 14.3 Stage 1 — Core Isolated Lending and Onyx Demonstration

Status: implemented on testnet.

- Isolated lending markets with independent liquidity, reserves, debt accounting and oracle state.
- Native GNOT liquidity and GRC20 collateral.
- Permissionless market creation with market-specific risk configuration.
- Supply, withdrawal, collateral deposit and withdrawal, borrowing and repayment.
- Utilization-based interest accrual and reserve accounting.
- Structured JSON read-only views.
- Frontend with Adena wallet integration.
- Controlled demo oracle so the hackathon demonstration has a predictable price.

Known gaps in the current code that are candidates for later work:

- A way to withdraw accumulated protocol reserves.
- Event emission (the realm currently keeps audit records only).
- Pagination for market listing.
- Repayment on behalf of another account.
- Measured gas costs for unbounded loops.
- A decision on whether to restrict collateral tokens with an allowlist.

## 14.4 Stage 2 — Oracle Reliability, Monitoring, Liquidation Verification and Security

Status: planned, with some verification work in progress.

Reliable collateral valuation is essential to lending security. Planned work:

- Stronger oracle validation and stale-price handling.
- Reporter availability monitoring and alerting, including visibility into whether each scheduled run was confirmed and read back on-chain.
- Independent reporters and a higher minimum quorum, replacing the single controlled reporter.
- A baseline for the first reported price, which is currently accepted without one.
- Guidance or enforcement for a minimum quorum, which can currently be as low as 1.
- Multisig or timelock control over the administrator and reporter keys.
- On-chain caps on market oracle parameters and a source observation timestamp.
- A production-grade price source, which may include GnoSwap market data. This requires verifying the existing TWAP reader as a working live Onyx oracle first. It is not yet verified.

Liquidation verification is treated as a security priority before any production deployment:

- More comprehensive liquidation tests, including edge cases and rounding.
- Stronger collateral and debt accounting checks.
- Handling for insufficient collateral and expanded bad-debt scenarios.
- A read-only view that previews the collateral a liquidator would receive, so `minCollateralOut` can be set meaningfully instead of 0.
- Handling for positions whose remaining collateral is worth too little to liquidate.

## 14.5 Stage 3 — Market Discovery and Developer Integration

Status: planned.

- Better market discovery: search, filtering, risk and oracle-status summaries.
- Pagination and richer read-only views.
- A documented, stable integration surface for wallets, dashboards and analytics.

The repository currently provides the frontend's own query and transaction code, a documented ABI (`frontend/docs/ABI.md`) and the Developer Integration documentation. There is no published SDK package. Future resources may include a typed integration SDK, reusable Gno interaction helpers, integration examples and tools for market analytics.

## 14.6 Stage 4 — Intent-Based Experience

Status: planned. No intent-based features exist in the current code.

The purpose is to make DeFi accessible to people who do not understand technical DeFi operations, or who simply want an easier way to use Cribb. Users should eventually be able to express what they want in ordinary language, and Cribb should guide them through the required steps.

Examples:

- "I want to create a lending market using GNS as collateral."
- "I want to supply 20 GNOT and earn interest."
- "I need to borrow 5 GNOT against my WUGNOT."
- "I want to repay half my loan."
- "I want to withdraw some collateral without risking liquidation."

The intent layer should eventually cover the broader Cribb experience: market creation, supplying, borrowing, repayment, collateral management and market discovery.

### Intended architecture

1. **The user expresses a goal** in natural language.
2. **An AI assistant interprets** the request into a structured intent.
3. **Cribb's deterministic logic validates** the operation against actual market state, balances, risk parameters and protocol rules.
4. **Cribb explains** the operation, risks, fees and expected effects in plain language.
5. **The user reviews and authorizes** the transaction through their wallet.

AI interprets and explains. It does not invent financial data, and it cannot bypass protocol rules. Validation and execution stay in deterministic code, and every transaction needs the user's own wallet authorization. Any future intent system must disclose transaction effects clearly and preserve user control.

## 14.7 Stage 5 — AI-Assisted Risk Monitoring and Transaction Preparation

Status: planned. Nothing here is implemented.

- Plain-language explanations of markets, positions and risk parameters.
- Position monitoring and risk alerts, such as a falling health factor or a stale oracle.
- Transaction preparation and simulation, so a user can see the expected effect before signing.
- Agent-readable market and position data to support the above.

These features would be advisory. They would prepare and explain, and the user would still authorize.

## 14.8 Stage 6 — User-Authorized Agent Integrations

Status: planned. No agent features or autonomous execution exist in the current code.

Longer-term, Cribb aims to be AI-compatible infrastructure. Potential capabilities:

- Agent-readable market and position data.
- AI-assisted market discovery and explanations.
- Position monitoring and risk alerts.
- Transaction preparation and simulation.
- User-authorized agents operating within explicit permissions and limits.
- Integrations with other Gno.land applications and agent tooling.

Agents must operate within transparent, user-defined permissions. Autonomous execution must never imply unrestricted access to user funds.

## 14.9 Stage 7 — Unified Token Launch, Liquidity and Lending

Status: planned. No token-launch code exists in the repository.

The objective is to reduce the steps required for a new asset to become usable in the Gno.land financial ecosystem, connecting token creation, liquidity and lending. The intended experience could guide users through:

1. Creating or selecting a token.
2. Establishing initial liquidity.
3. Configuring collateral parameters.
4. Connecting a supported price source.
5. Creating an isolated lending market.
6. Inviting lenders and borrowers.

This should make on-chain credit easier to reach without removing the need for careful risk configuration. A launch-to-lending flow depends on a trustworthy price source for new tokens (see Stage 2).

## 14.10 Stage 8 — Independent Audit and Production Readiness

Status: not started. An independent audit has not been completed.

- Expanding security-focused and adversarial tests.
- Completing liquidation verification.
- Reviewing oracle assumptions, administration and key management.
- Reviewing market accounting and isolation.
- Commissioning an independent audit and resolving findings.
- Revalidating critical fixes and defining operational safeguards.

Cribb should not be used with real funds before this stage is complete.

## 14.11 Long-Term Vision

Cribb's long-term vision is to become a permissionless credit layer for Gno.land: launching an asset, establishing liquidity, creating a lending market and accessing credit as connected parts of one experience, which anyone can use in plain language and which AI tools can help people use safely.

Cribb is being built incrementally, with protocol correctness, user control and security taking priority over feature expansion.

---

**Related documentation:** Introduction · Protocol Concepts · Oracle System · Risk Framework · Developer Integration
