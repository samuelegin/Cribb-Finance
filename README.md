# Cribb Finance

### The permissionless credit layer for Gno.land.

**Cribb Finance** is a Gno-native protocol for permissionless, isolated lending markets. It enables anyone to create a lending market for a registered GRC20 token, allowing holders to borrow native GNOT against their collateral without selling their tokens.

Cribb gives every new token, DAO, and DeFi application in the Gno.land ecosystem a potential path to on-chain credit from day one.

## Project status

| Item | Status |
| --- | --- |
| Network | Gno.land Onyx testnet (`onyx-1`) |
| Core lending flow | Implemented: create market, supply GNOT, deposit collateral, borrow GNOT, repay, withdraw |
| Liquidation | Implemented in the realm, still under verification |
| Demo price feed | Controlled oracle on Railway (`controlled-oracle/`) |
| Live USD values in the UI | Implemented (GnoSwap reference prices, display only) |
| GnoSwap TWAP updater (`updater/`) | Built, disabled |
| Security audit | Not done |

> Experimental testnet software. Unaudited. Do not use real funds.

## The Problem

New token projects need liquidity and utility. But launching a token does not automatically give holders access to credit.

In an emerging ecosystem like Gno.land, projects may have to wait for lending infrastructure, rely on centralized decisions, or encourage holders to sell their tokens when they need liquidity.

Existing lending designs can also expose unrelated markets to shared liquidity and accounting risks.

Gno.land needs an open credit primitive that is permissionless, composable, and designed around isolated risk.

## The Solution

Cribb introduces isolated lending markets native to Gno.land.

Each market pairs native GNOT liquidity with a specific GRC20 collateral asset. Lenders supply GNOT to earn interest, while borrowers deposit collateral to borrow GNOT.

Each market maintains its own risk parameters, liquidity accounting, reserves, and oracle state.

The result: permissionless access to credit, with market-specific risk designed to limit the impact of failures in individual markets.

## Why Cribb Matters to Gno.land

### 1. Instant utility for new GRC20 tokens

Any eligible registered GRC20 token can become the collateral asset of a dedicated Cribb market.

- **Liquidity without selling:** Token holders can borrow GNOT against their assets instead of immediately selling them on a DEX.
- **Permissionless market creation:** Builders do not need to wait for a central authority to approve a new market.
- **Day-one financial utility:** New tokens can potentially gain a lending use case as soon as suitable market infrastructure and pricing are available.

### 2. Isolated risk, reduced systemic contagion

Every Cribb market maintains independent liquidity and accounting.

- Market-specific reserves and debt accounting.
- Independent risk parameters.
- Market-specific oracle state.
- Separate collateral and borrowing relationships.

This architecture is designed to contain market-level failures rather than expose every market to one shared pool of risk. Isolation does not eliminate smart-contract, oracle, or ecosystem-wide risks.

### 3. A composable primitive for other builders

Cribb is designed to be infrastructure other Gno.land applications can build on.

Its architecture separates stateless financial logic from persistent realm state and exposes JSON views for integrations.

Potential integrations include:

- Yield aggregators.
- Leveraged vaults.
- DAO treasury management tools.
- Automated liquidation bots.
- Other Gno-native DeFi applications.

### 4. An open-source reference implementation

Cribb contributes a practical implementation of lending-market infrastructure to the Gno.land ecosystem.

The project includes Gno unit tests, mutation testing, static checks, architecture documentation, and explicit security notes.

## How It Works

Cribb is designed for permissionless participation. You do not have to be a lender to create a market, and you do not have to create a market to participate in lending or borrowing.

1. **Create a market:** Anyone can create a dedicated market for an eligible registered GRC20 collateral token by configuring its risk parameters. Creating a market does not require you to supply liquidity.
2. **Supply GNOT (optional):** Users who want to provide liquidity can deposit native GNOT into a market and earn interest from borrowing activity. Supplying is completely optional. A market can exist before anyone supplies liquidity, and other users can supply GNOT whenever they choose.
3. **Deposit collateral:** Users who want to borrow approve the Cribb realm to access their eligible GRC20 tokens and deposit collateral into the relevant market.
4. **Borrow GNOT:** Borrowers can borrow available GNOT against their deposited collateral, subject to the market's collateral requirements, oracle price, risk parameters, and available liquidity.
5. **Repay:** Borrowers can repay their outstanding debt, including accrued interest.
6. **Withdraw:**
   - **Lenders:** Withdraw available supplied GNOT, subject to market liquidity and protocol rules.
   - **Borrowers:** Withdraw collateral when their remaining position satisfies the protocol's health requirements.

Interest accrues according to each market's utilization-based interest-rate model.

**Two independent ways to participate:** Supply GNOT to earn lending yield, or deposit GRC20 collateral to access GNOT credit. You can also simply create a market and let others participate.

## Live USD Values

The interface shows USD next to GNOT and collateral amounts, so users can read balances, positions and borrowing room in familiar terms.

- **Where:** wallet balance, market totals, collateral price, available liquidity and collateral locked (market list), supplied, collateral, debt and reserves (market page), position collateral value and remaining borrowing room, the amount typed into any action, and the Create form (token reference price, minimum debt).
- **Source:** GnoSwap's public price API, refreshed every 60 seconds and when the tab regains focus. If the browser blocks the direct call, the app uses the same-origin rewrite in `vercel.json` / `vite.config.js`.
- **Display only:** USD figures are never used in a transaction and are not the on-chain oracle price. If the feed is unavailable, USD lines simply do not appear.
- **Note:** GnoSwap prices reflect mainnet, not Onyx.

## Architecture

Cribb uses a Gno-native package and realm architecture.

| Component | Responsibility |
| --- | --- |
| Pure package (`p/.../cribb`) | Stateless financial logic, types, calculations, and accounting primitives |
| Realm (`r/.../cribb`) | Persistent market state, user operations, oracle state, and protocol entry points |
| GRC20 adapter | Collateral approval and transfer integration |
| JSON views | Read-only market, position, and oracle information |
| Frontend | React/Vite application with Adena wallet integration and live USD reference values |
| Controlled oracle | Demo price publisher run as a Railway cron job (`controlled-oracle/`) |
| GnoSwap updater | TWAP price reader, disabled (`updater/`) |

### On-chain packages

**Pure package**

`gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

**Realm**

`gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

**Network:** Gno.land Onyx Testnet (`onyx-1`)

## Tech Stack

- **Blockchain:** Gno.land
- **Smart contracts:** Gno
- **Frontend:** React, Vite, JavaScript
- **Wallet:** Adena
- **Token standard:** GRC20
- **Testing:** GnoVM tests, Python verification scripts, frontend tests
- **Network:** Onyx testnet

## Verification and Testnet Status

Cribb has progressed beyond a frontend mockup. Its contracts have been deployed to Onyx and its main lending lifecycle has been exercised through the frontend.

### Verification results

| Check | Result |
| --- | --- |
| Pure package Gno unit tests | 32 passed |
| Realm Gno unit tests | 65 passed |
| Mutation tests | 16/16 caught |
| Static verification checks | Passed |
| Frontend tests | 65 passed |
| Vite production build | Passed |
| Controlled oracle tests | 8 passed |
| GnoSwap updater tests | 65 passed |

The frontend, controlled oracle and updater results were re-run on December 11, 2026. The Gno, mutation and static results were recorded on a local Windows run (Gno v1.8.0).

**Manifest status:** `verify_manifest.py` and `verify_source_unchanged.py` currently report a mismatch against the frozen Stage B manifest. This is expected: `engine.gno` (the debt-free `withdrawCollateral` fix), `cribb_test.gno` and `fundsafety_test.gno` changed after the manifest was written (see `contracts/CHANGELOG.md`). The manifests have not been regenerated, so they do not attest to the deployed source.

### Tested on-chain lifecycle

- GNOT supply.
- GNOT withdrawal.
- GRC20 collateral approval.
- Collateral deposit.
- GNOT borrowing.
- Debt repayment.
- Collateral withdrawal.

These results demonstrate testnet functionality, not financial security or production readiness.

## Demo oracle

For the demo, prices are posted by a controlled oracle: a cron job in `controlled-oracle/` that submits prices chosen by the team through the realm's normal `SubmitPrice` path. It runs every 5 minutes on Railway (`railway.json`).

- Prices are set in `controlled-oracle/prices.json` or the `PRICES_JSON` Railway variable. Big moves are walked in steps so the circuit breaker does not trip.
- Each market runs in `fixed` mode (publish the configured price) or `wobble` mode (a small random variation, at most ±500 bps, so the UI looks live).
- The reporter wallet must be the only registered reporter, with market quorum 1.
- It reuses the RPC reader and signer from `updater/`, runs in dry-run mode unless `DRY_RUN` is exactly `false`, and refuses to run unless `CHAIN_ID` is `onyx-1` or `dev`.
- The frontend labels the feed as a demo oracle.
- The original GnoSwap TWAP updater in `updater/` is kept, disabled and unchanged.

This is a trusted price source, not a market oracle. It is for demonstration only.

### Railway setup

`railway.json` already defines the build (`npm ci --prefix updater`), the start command (`node controlled-oracle/src/index.js`) and the schedule (`*/5 * * * *`). Set these variables on the Railway service:

| Variable | Value |
| --- | --- |
| `CHAIN_ID` | `onyx-1` |
| `RPC_URL` | `https://rpc.onyx.testnets.gno.land:443` |
| `REALM` | `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |
| `REPORTER_ADDRESS` | The reporter wallet's `g1…` address |
| `REPORTER_MNEMONIC` | The reporter wallet's mnemonic (Railway secret, never committed) |
| `GAS_WANTED` | Measured with `gnokey … -simulate only` |
| `GAS_FEE_UGNOT` | Current Onyx minimum gas price × gas |
| `DRY_RUN` | `true` first, then `false` to send transactions |
| `PRICES_JSON` | Optional price override |

Optional: `MAX_DEPOSIT_UGNOT` (default 0), `STEP_MARGIN_BPS` (200), `MAX_BLOCK_AGE_SECONDS` (120), `RUN_TIMEOUT_SECONDS` (120).

One-time on-chain setup with the admin key: `AddReporter` for the new reporter wallet, `RemoveReporter` for any other reporter (the price is the median of all fresh reporters), fund the reporter with testnet GNOT for gas, and make sure each market's `maxPriceAgeBlocks` covers at least five minutes.

Start with `DRY_RUN=true`, read the logs, then switch to `false`. A successful Railway run does not by itself prove a price was accepted on-chain: the job logs a post-submit readback (`newPrice`, `usable`, `tripped`), and the market's on-chain oracle state is the source of truth. A tripped circuit breaker needs administrator recovery (`RecoverOracle`). See `controlled-oracle/README.md` for details.

## Screenshots

| Markets | Create a Cribb |
| ------- | -------------- |
| ![Markets](docs/screenshots/markets.png) | ![Create a Cribb](docs/screenshots/create_cribb.png) |

| Supply | Borrow |
| ------ | ------ |
| ![Supply](docs/screenshots/supply.png) | ![Borrow](docs/screenshots/borrow.png) |

## Running Locally

### Requirements

- Gno v1.8.0
- Go environment configured for Gno
- Python 3
- Node.js 22
- npm
- Adena wallet for frontend testnet interactions

### Verify the contracts

```bash
cd contracts

python tools/verify_manifest.py
python tools/verify_source_unchanged.py

gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb

gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb

python tools/stage_b_checks.py static
python tools/stage_b_checks.py mutate
```

### Run the controlled oracle tests

From the repository root:

```bash
npm ci --prefix updater
npm run oracle:test
```

Optional dry run (sends nothing):

```bash
DRY_RUN=true CHAIN_ID=onyx-1 RPC_URL=https://rpc.onyx.testnets.gno.land:443 \
REALM=gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb \
REPORTER_ADDRESS=<g1…> GAS_WANTED=1 GAS_FEE_UGNOT=1 npm run oracle
```

### Run the updater tests

```bash
cd updater
npm ci
npm test
```

### Run the frontend

```bash
cd frontend

npm ci
npm test
npx vite build
npm run dev
```

### Frontend environment

Create a local `.env` file in `frontend/`:

```env
VITE_GNO_CHAIN_ID=onyx-1
VITE_GNO_RPC_URL=https://rpc.onyx.testnets.gno.land:443
VITE_REALM=gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
VITE_REALM_ADDR=g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2
```

Never commit private keys, wallet credentials, seed phrases, or local environment files.

For deployment and Windows-specific instructions, see:

- `DEPLOYMENT_ONYX.md`
- `contracts/VERIFY_WINDOWS.md`

## Security and Known Limitations

**Cribb is unaudited and is not safe for real funds.**

The protocol is an experimental testnet implementation. A successful deployment and passing tests do not establish financial safety.

Important limitations include:

- **Oracle trust assumptions:** The demo oracle is fully admin-controlled, and the underlying reporter model carries trust and manipulation risks.
- **Oracle availability:** A thin reporter quorum or oracle failure can affect borrowing, withdrawals, and liquidations.
- **Liquidation verification:** Liquidation behavior requires further dedicated testing.
- **External token integration:** GRC20 registry and transfer behavior must be validated against the relevant deployed implementations.
- **USD display:** USD values are mainnet GnoSwap reference prices, shown for information only.
- **Production readiness:** Independent security auditing, additional adversarial testing, and operational safeguards are still required.

Read `contracts/SECURITY_NOTES.md` before interacting with the protocol.

**Do not use Cribb with real assets or on mainnet.**

## Roadmap

Cribb's long-term vision is to become a unified credit and liquidity layer for the Gno.land ecosystem, connecting token creation, liquidity provisioning, lending, and automated DeFi strategies.

| Status | Milestone |
| --- | --- |
| Completed | Core isolated lending engine and financial logic |
| Completed | Onyx testnet deployment |
| Completed | Permissionless market creation and oracle setup |
| Completed | Frontend wallet integration and lending lifecycle |
| Completed | Live USD reference values across the interface |
| In progress | Security review and additional adversarial testing |
| Planned | Dedicated liquidation testing and oracle improvements |
| Planned | **GnoSwap oracle integration** (the TWAP reader in `updater/` is built but disabled): Integrate GnoSwap market data and pricing infrastructure to strengthen collateral price discovery and reduce reliance on the initial reporter-based oracle model |
| Planned | **Unified token launch and liquidity:** Enable builders to launch GRC20 tokens and access Cribb market creation and liquidity provisioning from one interface |
| Planned | **Launch-to-lending experience:** Connect token launches, immediate liquidity provisioning, and lending market creation so new projects can move from token creation to financial utility in one place |
| Planned | **Intent-based interactions:** Allow users to express financial goals, such as supplying liquidity, borrowing, or managing positions, through simplified intent-based workflows |
| Planned | **Agentic DeFi actions:** Introduce user-authorized agents that can monitor positions, identify opportunities, and execute permitted actions such as supplying, repaying, or managing collateral |
| Planned | External developer integrations, SDKs, and composable DeFi applications |
| Planned | Independent security audit and production-readiness work |

### The long-term vision

**Launch. Supply. Borrow. Automate.**

Cribb aims to give Gno.land builders a single place to launch tokens, establish liquidity, create lending markets, and access credit.

Instead of treating token launches, liquidity, and lending as disconnected activities, Cribb's vision is to connect them into one composable financial experience.

Agentic actions and intent-based interactions will extend this experience by allowing users to authorize automated workflows while retaining control over their assets and permissions.

All roadmap items are planned capabilities, not claims about currently deployed functionality.

## Contributing

Cribb is an open-source project. Contributions, reviews, bug reports, and integration ideas from the Gno.land community are welcome.

Before proposing changes to financial logic or deployed contracts, review the architecture and security documentation.

Please report security vulnerabilities responsibly rather than publishing exploitable details.

## License

Cribb Finance is released under the MIT License. See [`LICENSE`](LICENSE).

---

**Built for Gno.land.**

*Permissionless markets. Isolated risk. Composable credit.*
