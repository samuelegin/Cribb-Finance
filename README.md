# Cribb Finance

### The permissionless credit layer for Gno.land.

**Cribb Finance** is a Gno-native protocol for permissionless, isolated lending markets. It enables anyone to create a lending market for a registered GRC20 token, allowing holders to borrow native GNOT against their collateral without selling their tokens.

Cribb gives every new token, DAO, and DeFi application in the Gno.land ecosystem a potential path to on-chain credit from day one.

## Project status

| Item | Status |
| --- | --- |
| Network | Gno.land Mainnet (`gnoland-1`) and Onyx testnet (`onyx-1`) |
| Core lending flow | Implemented: create market, supply GNOT, deposit collateral, borrow GNOT, repay, withdraw |
| Liquidation | Implemented in the realm |
| Demo price feed | Controlled oracle on Railway (`controlled-oracle/`) |
| Live USD values in the UI | Implemented (GnoSwap reference prices, display only) |
| GnoSwap TWAP updater (`updater/`) | Built, disabled |

## The Problem

Projects and tokens need liquidity and utility, but launching a token does not automatically give holders access to credit.

In an emerging ecosystem like Gno.land, projects may have to wait for lending infrastructure, rely on centralized decisions, and holders sell their tokens when they need liquidity.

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

**Manifest status:** `verify_manifest.py` and `verify_source_unchanged.py` currently report a mismatch against the frozen manifest. This is expected: `engine.gno` (the debt-free `withdrawCollateral` fix), `cribb_test.gno` and `fundsafety_test.gno` changed after the manifest was written (see `contracts/CHANGELOG.md`). The manifests have not been regenerated, so they do not attest to the deployed source.

### Tested on-chain lifecycle

- GNOT supply.
- GNOT withdrawal.
- GRC20 collateral approval.
- Collateral deposit.
- GNOT borrowing.
- Debt repayment.
- Collateral withdrawal.

## Oracle Architecture and TWAP Integration

### Why Cribb currently uses a controlled oracle

Cribb was designed to use on-chain TWAP pricing through GnoSwap. Before relying on this integration, we investigated multiple GnoSwap liquidity pools across Onyx Testnet and Gno.land Mainnet.

Our investigation revealed an important ecosystem-level limitation: available pool observation histories and trading activity were not consistently sufficient to support dependable historical TWAP pricing.

We observed several challenges:

- Some pools had insufficient initialized historical observations.
- Existing observations could be separated by long periods, indicating sparse observation updates.
- Some pools had insufficient recent activity to maintain the freshness required by our configured lookback window.
- Increasing `observationCardinalityNext` reserves capacity for future observations but does not create historical data or generate new observations without subsequent pool activity.
- A successful `OracleConsult` response does not, by itself, prove that a genuine historical TWAP exists for the requested period. The result must be validated against actual observation coverage.

#### Example: Onyx WUGNOT/GNS pool

Our investigation of the WUGNOT/GNS 0.3% pool on Onyx found an observation cardinality of 100, but only three initialized observations.

The observations were approximately 2 hours 14 minutes and 1 hour 13 minutes apart. The newest initialized observation was not being refreshed frequently enough for the updater's freshness requirements.

This demonstrated that observation capacity alone was not the issue. Pool activity and observation-update frequency were also critical.

#### Example: Mainnet WUGNOT/GNS pool

Further investigation on Gno.land Mainnet found:

- Pool existence confirmed.
- Current tick: `14075`.
- `observationCardinality`: `1`.
- `observationCardinalityNext`: `1`.
- Only one initialized observation.

Although `OracleConsult` returned a tick and harmonic mean liquidity, the available history could not establish a genuine historical TWAP over our target lookback window.

We therefore chose not to treat the returned value as verified historical market pricing.

### Controlled oracle for the current demo

Rather than introduce an unreliable price feed into a lending protocol, we implemented a controlled demo oracle.

The service is a cron job in `controlled-oracle/` that submits team-configured prices through the realm's normal `SubmitPrice` path. It runs every five minutes on Railway (`railway.json`).

- Prices are configured in `controlled-oracle/prices.json` or through the `PRICES_JSON` Railway variable.
- Large price movements are submitted in steps to respect the protocol's circuit-breaker limits.
- Each market supports `fixed` mode (publish a configured price) or `wobble` mode (a small variation of at most ±500 bps for demonstration).
- The reporter wallet must be the only registered reporter, with market quorum set to 1.
- The service reuses the RPC reader and signer from `updater/`.
- It runs in dry-run mode unless `DRY_RUN` is exactly `false`.
- It refuses to run unless `CHAIN_ID` is `onyx-1` or `dev`.
- The frontend explicitly labels this feed as a demo oracle.

This is a trusted, team-controlled price source, not a permissionless market-price oracle. It is intended exclusively for demonstration.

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

### TWAP updater: implemented, awaiting reliable market data

The original GnoSwap TWAP updater remains in `updater/`, separate from the controlled demo oracle.

It contains the infrastructure for:

- Reading GnoSwap pool observations.
- Calculating time-weighted average ticks using integer arithmetic.
- Validating historical observation coverage and freshness.
- Checking liquidity and price divergence.
- Rejecting stale observations and insufficient historical coverage.
- Preparing validated prices for Cribb's normal oracle submission flow.

The remaining challenge is obtaining sufficiently active pools with reliable observation history across the required lookback period.

We have deliberately retained strict validation rather than weakening the safeguards to make an unreliable TWAP appear operational.

Once suitable observation coverage and pool activity are available and verified, the updater can be connected to Cribb's normal oracle submission flow, replacing the controlled demo feed.

**The controlled oracle is an interim demonstration mechanism. The TWAP integration is implemented and retained, pending reliable observation coverage and final integration validation.**

### Security and transparency

The controlled oracle introduces trust in the configured reporter and team-selected prices.

## Screenshots

| Markets | Create a Cribb |
| ------- | -------------- |
| ![Markets](docs/screenshots/markets.png) | ![Create a Cribb](docs/screenshots/create_cribb.png) |

| Supply | Borrow |
| ------ | ------ |
| ![Supply](docs/screenshots/supply.png) | ![Borrow](docs/screenshots/borrow.png) |

## Deployments

### Gno.land Mainnet (`gnoland-1`)

- Package (`/p/`): https://gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
- Realm (`/r/`): https://gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb

### Gno.land Onyx Testnet (`onyx-1`)

- Package (`/p/`): https://onyx.testnets.gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
- Realm (`/r/`): https://onyx.testnets.gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb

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

Important limitations include:

- **Oracle trust assumptions:** The demo oracle is fully admin-controlled, and the underlying reporter model carries trust and manipulation risks.
- **Oracle availability:** A thin reporter quorum or oracle failure can affect borrowing, withdrawals, and liquidations.
- **External token integration:** GRC20 registry and transfer behavior must be validated against the relevant deployed implementations.
- **USD display:** USD values are mainnet GnoSwap reference prices, shown for information only.

Read `contracts/SECURITY_NOTES.md` before interacting with the protocol.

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
| Planned | Oracle improvements |
| Planned | **GnoSwap oracle integration** (the TWAP reader in `updater/` is built but disabled): Integrate GnoSwap market data and pricing infrastructure to strengthen collateral price discovery and reduce reliance on the initial reporter-based oracle model |
| Planned | **Unified token launch and liquidity:** Enable builders to launch GRC20 tokens and access Cribb market creation and liquidity provisioning from one interface |
| Planned | **Launch-to-lending experience:** Connect token launches, immediate liquidity provisioning, and lending market creation so new projects can move from token creation to financial utility in one place |
| Planned | **Intent-based interactions:** Allow users to express financial goals, such as supplying liquidity, borrowing, or managing positions, through simplified intent-based workflows |
| Planned | **Agentic DeFi actions:** Introduce user-authorized agents that can monitor positions, identify opportunities, and execute permitted actions such as supplying, repaying, or managing collateral |
| Planned | External developer integrations, SDKs, and composable DeFi applications |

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