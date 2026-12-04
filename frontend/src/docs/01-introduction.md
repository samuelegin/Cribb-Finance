# 01 — Introduction

## Welcome to Cribb Finance

**The Permissionless Credit Layer for Gno.land.**

Welcome to the official documentation for Cribb Finance, a Gno-native protocol introducing permissionless, isolated lending markets to the Gno.land ecosystem.

Cribb enables users to create dedicated lending markets for eligible registered GRC20 collateral assets. Within these markets, participants can supply native GNOT to provide lending liquidity, while borrowers can deposit supported GRC20 tokens as collateral to access GNOT liquidity.

Cribb is designed to make on-chain credit infrastructure accessible to token holders, builders, communities, DAOs, and decentralized applications across Gno.land.

This documentation explains the protocol's design, lending mechanisms, architecture, smart contracts, integration interfaces, security assumptions, and development roadmap.

Whether you are exploring Cribb as a user, studying its architecture as a developer, or considering building an application on top of it, this documentation provides a starting point.

---

## What is Cribb Finance?

Cribb Finance is a permissionless lending protocol built natively on Gno.land.

Its core primitive is the isolated lending market.

Each market connects a specific eligible GRC20 collateral asset with native GNOT borrowing liquidity. Market creators configure the parameters governing their markets, while lenders and borrowers participate independently.

The protocol supports two primary participation paths:

**Lending:** Users supply GNOT to a market, making liquidity available for borrowing and earning interest from borrowing activity.

**Borrowing:** Users deposit eligible GRC20 collateral and borrow available GNOT, subject to collateral requirements, oracle pricing, market parameters, and available liquidity.

Market creation is independent of liquidity provision. Anyone can create an eligible market without supplying GNOT. Other participants can provide liquidity whenever they choose.

Cribb's architecture separates financial logic from persistent realm state using Gno's package and realm model.

### The Core Idea

A token should have the potential to provide more than ownership or speculative value. It should be possible for eligible token holders to use their assets as collateral to access credit without immediately selling them.

Cribb aims to make that possible through permissionless lending infrastructure.

---

## The Problem We're Solving

Launching a token does not automatically give its holders access to financial infrastructure.

In emerging ecosystems, new projects may have limited lending options. Token holders who need liquidity may have to sell their assets, while builders may depend on external platforms or centralized market approval before establishing lending utility.

There are several underlying problems.

### 1. Limited Access to Credit

Token holders may own assets they believe in but have no accessible way to use those assets as collateral for borrowing.

### 2. Dependence on Centralized Market Approval

New projects may need permission from external platforms before their tokens can participate in lending markets.

This can limit experimentation and slow down the development of financial utility across an ecosystem.

### 3. Shared Risk Exposure

Lending architectures built around shared liquidity and accounting can create dependencies between otherwise unrelated assets and markets.

Problems in one part of a shared system may affect other participants.

### 4. Fragmented Financial Infrastructure

Token launches, liquidity provisioning, lending, and other DeFi activities are frequently handled by separate applications.

This makes it harder for builders to create connected financial experiences.

### The Opportunity

Gno.land needs an open credit primitive that allows developers and communities to establish lending markets around eligible assets without depending on a single central market operator.

Cribb is designed to address this need.

---

## Our Approach to Isolated Lending

Cribb organizes lending activity into independent markets rather than relying on one universal shared lending pool.

Each market maintains its own:

- Collateral asset.
- GNOT liquidity accounting.
- Borrowing and debt accounting.
- Risk configuration.
- Reserves.
- Oracle state.

This separation is designed to reduce direct risk exposure between unrelated markets.

For example, a market accepting one GRC20 token does not automatically share its collateral accounting or borrowing relationships with a market accepting another token.

Market isolation is a risk-management design. It does not eliminate smart contract vulnerabilities, oracle manipulation, liquidity shortages, or ecosystem-wide risks.

### Permissionless by Design

Cribb is designed to allow eligible participants to create markets without waiting for centralized listing approval.

Market creators establish the market configuration, while lenders and borrowers decide independently whether to participate.

### Independent Participation

Creating a market does not require supplying liquidity.

Supplying liquidity does not require creating a market.

Borrowers can participate in existing markets where suitable liquidity and collateral support are available.

---

## Core Concepts

Understanding the following concepts will help you navigate the protocol.

| Concept | Description |
|---|---|
| Lending Market | An isolated lending environment associated with a specific collateral asset |
| GNOT | Native Gno.land asset used as the borrowing and lending liquidity asset |
| GRC20 | Gno token standard used for supported collateral assets |
| Collateral | Eligible GRC20 assets deposited to secure a borrow position |
| Supply | Depositing GNOT into a market to provide borrowing liquidity |
| Borrow | Accessing available GNOT liquidity against deposited collateral |
| Repayment | Returning borrowed GNOT and settling outstanding debt |
| Market Utilization | The relationship between borrowed liquidity and available supplied liquidity |
| Oracle | The price-reporting mechanism used to value collateral |
| Risk Parameters | Market-specific configuration governing borrowing and collateral requirements |
| Liquidation | A risk-management mechanism intended to address unhealthy borrowing positions; implementation details and verification status are documented separately |

For detailed explanations, see [Protocol Concepts].

---

## Protocol Capabilities

Cribb's current implementation focuses on the foundational lending lifecycle.

### Market Creation

Permissionless creation of isolated lending markets for eligible registered GRC20 collateral assets.

### GNOT Liquidity Provision

Lenders can supply native GNOT to make liquidity available for borrowers.

### GRC20 Collateral

Borrowers can approve and deposit supported GRC20 tokens into their selected markets.

### GNOT Borrowing

Eligible borrowers can access available GNOT liquidity subject to market risk parameters and collateral requirements.

### Repayment and Withdrawals

Borrowers can repay outstanding debt and withdraw eligible collateral. Lenders can withdraw available supplied liquidity subject to protocol rules.

### Oracle Integration

Markets maintain oracle state for collateral price information used in lending decisions.

### Read-only Data Interfaces

The protocol exposes JSON views intended to make market, position, and oracle information accessible to frontend applications and potential integrations.

---

## Project Status

Cribb Finance is deployed on the Gno.land Onyx testnet.

The current implementation includes the core isolated lending engine, market creation, GNOT supply, GRC20 collateral deposits, borrowing, repayment, withdrawals, oracle functionality, and frontend wallet integration.

The main lending lifecycle has been exercised through the frontend using testnet transactions.

### Current Verification

| Verification | Result |
|---|---|
| Pure package Gno tests | 32 passed |
| Realm Gno tests | 60 passed |
| Mutation tests | 16/16 caught |
| Static verification checks | Passed |
| Frontend tests | Passed |
| Vite production build | Passed |
| Onyx testnet lending lifecycle | Exercised |

These results demonstrate development and testnet functionality. They do not establish financial security or production readiness.

### Network Information

| Property | Value |
|---|---|
| Blockchain | Gno.land |
| Network | Onyx Testnet |
| Chain ID | `onyx-1` |
| Wallet | Adena |
| Collateral standard | GRC20 |
| Borrowing asset | Native GNOT |

**Realm:** `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

**Pure package:** `gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

---

## Important Disclaimers

Cribb Finance is an experimental testnet protocol.

- The protocol has not undergone an independent security audit.
- It is not intended for production use or real financial assets.
- Oracle reporting introduces trust, availability, and manipulation risks.
- Liquidation behavior requires further dedicated verification.
- External GRC20 token integration must be validated against the relevant implementations.
- Passing tests and successful testnet transactions do not guarantee financial safety.

Do not use Cribb with real assets or on mainnet.

Review the Security and Risk documentation before interacting with the protocol.

---

## Where to Go Next

- **Getting Started:** Learn how to access Cribb and connect your wallet.
- **Protocol Concepts:** Understand lending markets, collateral, interest, and oracle pricing.
- **User Guides:** Follow the lending and borrowing workflows.
- **Protocol Architecture:** Explore the underlying Gno package and realm design.
- **Developer Integration:** Learn how other applications can consume Cribb's data and interact with its contracts.
- **Security:** Understand the protocol's risk assumptions and known limitations.

**Cribb Finance**

Permissionless markets. Isolated risk. Composable credit.
