# 12 — Deployment and Operations

## 12.1 Environment Requirements

Cribb consists of Gno.land smart contracts and a React frontend.

Developers working with the project need the appropriate tools for both environments.

### Smart Contract Development

The contract development environment requires:

- Go (the repository's Windows guide asks for Go 1.25.9 or newer) and the Gno toolchain. The reported results were produced with Gno v1.8.0.
- Python 3, used by the repository's manifest, static-check and mutation scripts in `contracts/tools/`.
- Access to the Cribb repository.
- A Gno.land network endpoint.
- A funded testnet account for deployment and transaction testing.

### Frontend Development

The frontend environment requires:

- Node.js.
- npm.
- A compatible browser.
- Adena wallet for wallet connection and transaction authorization.
- Access to the configured Gno.land RPC endpoint.

The repository's configuration files should be treated as the source of truth for specific tool versions and dependency requirements.

## 12.2 Local Development Setup

Clone the Cribb repository:

`git clone https://github.com/samuelegin/Cribb-Finance.git`

Navigate into the project:

`cd Cribb-Finance`

The repository contains the contract and frontend components.

The main project areas include:

- `contracts/` — Gno smart contract packages and realm implementation.
- `frontend/` — React application and frontend configuration.
- `README.md` — Project overview and development information.
- `DEPLOYMENT_ONYX.md` — Onyx preflight findings, deployment commands and recovery steps.
- `contracts/VERIFY_WINDOWS.md` — Windows verification guide.

Developers should inspect the repository structure and README before running commands.

### Contract Setup

Install and configure the required Go and Gno toolchain.

Navigate to the contracts directory:

`cd contracts`

Run the pure package and realm tests separately:

`gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

`gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

The reported results are 32 passing tests for the pure package and 60 for the realm. Do not use `gno test ./...` as the pass criterion, because the vendored test scaffolding in `contracts/` is not part of the deployment.

The repository also provides scripts for manifest verification (`tools/verify_manifest.py`), source-unchanged verification (`tools/verify_source_unchanged.py`), static checks (`tools/stage_b_checks.py static`) and mutation testing (`tools/stage_b_checks.py mutate`).

### Frontend Setup

Navigate to the frontend directory:

`cd frontend`

Install dependencies:

`npm install`

Run the frontend tests:

`npm test`

Start the development server:

`npm run dev`

Vite will start the local development server and display the address where the application can be accessed.

The frontend needs network configuration before it can read from a chain. Copy `frontend/.env.example` to `.env` and fill in the values described in the Environment Variables section. Until the chain ID and RPC URL are set, the app shows a configuration error instead of guessing a network.

## 12.3 Contract Deployment

Cribb's smart contracts target Gno.land. The project's current target is the Onyx testnet.

The deployment process involves publishing the pure package and persistent realm to the target network. The realm imports the pure package, so the pure package must be published first.

The deployment information for the current Onyx testnet instance is documented in the repository's deployment guide.

Developers deploying a new instance should:

1. Configure the intended Gno.land network.
2. Verify the deployment account and available testnet funds. Because the package paths contain the namespace `g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm`, the deploying key's address must be exactly that address. The realm also hard-codes it as the initial admin.
3. Confirm that the packages the realm imports exist on the target network, in particular `gno.land/p/nt/grc20/v0` and `gno.land/r/nt/grc20reg/v0`, and that the registry API matches the one the GRC20 adapter calls.
4. Run a dry run with `-simulate only` to check gas, storage cost and whether test files are accepted.
5. Publish the pure package.
6. Publish the persistent realm using the correct package and realm paths. A new package is enabled a few seconds after it is published; query its status until it reports `live`.
7. Verify that the realm can be queried.
8. Confirm that the expected public interfaces are available.
9. Test the core lending lifecycle.

The realm directory contains `_test.gno` files that import test-only token realms which do not exist on Onyx. Whether the chain compiles or stores those files is settled by the dry run, so do it before broadcasting. Never deploy the vendored `p/nt/*`, `p/moul/*`, `r/nt/grc20reg/v0` or `r/test/*` code; it is local test scaffolding.

Deployment commands and transaction formats are Gno-toolchain-specific. Follow `DEPLOYMENT_ONYX.md` rather than assuming EVM deployment procedures apply. Keep a record of the transaction hash, height and package path of each deployment.

## 12.4 Onyx Testnet Configuration

The current Cribb deployment uses Gno.land Onyx testnet.

| Property | Value |
|---|---|
| Network | Gno.land Onyx Testnet |
| Chain ID | `onyx-1` |
| RPC endpoint | `https://rpc.onyx.testnets.gno.land:443` |
| Realm path | `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |
| Realm address | `g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2` |
| Explorer | `https://onyx.testnets.gno.land` |
| Pure package | `gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |

Applications must use the correct network configuration to read protocol data and submit transactions.

The realm address can be read from the realm itself through `RealmAddress()`. Using the wrong chain or realm may result in failed transactions or interactions with an unintended deployment.

The Onyx testnet is expected to change over time. Confirm the current chain ID, RPC endpoint and Gno version against the official Gno.land documentation before relying on these values.

## 12.5 Frontend Deployment

The Cribb frontend is a React application built with Vite.

The production frontend can be built using:

`npm run build`

The generated production assets are placed in the `dist/` directory.

The current project deployment uses Vercel. The documentation pages use hash-based routes (for example `#/docs/deployment-and-operations`), so no server-side rewrite rules are required.

The frontend project should use the `frontend/` directory as its root, with the following build configuration:

| Setting | Value |
|---|---|
| Root directory | `frontend` |
| Build command | `npm run build` |
| Output directory | `dist` |

The hosting platform serves the generated static frontend assets.

Set the environment variables in the hosting platform's project settings before building, because Vite embeds them at build time. A successful frontend deployment does not automatically verify smart contract connectivity or wallet transaction functionality. These must be tested separately.

## 12.6 Environment Variables

The frontend uses environment variables to configure its Gno.land connection and transaction parameters.

The current Onyx testnet configuration includes:

| Variable | Purpose |
|---|---|
| `VITE_GNO_CHAIN_ID` | Required. Network chain identifier, exactly as Adena reports it. No default. |
| `VITE_GNO_RPC_URL` | Required. Gno.land RPC endpoint, which must allow browser CORS. No default. |
| `VITE_REALM` | Deployed Cribb realm path. Defaults to the path below. |
| `VITE_REALM_ADDR` | Realm address. Optional fallback: the app reads the GRC20 spender address from `RealmAddress()`. |
| `VITE_GAS_FEE` | Transaction gas fee in ugnot. Repository default `1000000`. |
| `VITE_GAS_WANTED` | Transaction gas limit. Repository default `30000000`. |
| `VITE_EXPLORER_URL` | Optional. Base URL for transaction links. |
| `VITE_GITHUB_URL`, `VITE_X_URL` | Optional. Social links. |

Current testnet values:

```env
VITE_GNO_CHAIN_ID=onyx-1
VITE_GNO_RPC_URL=https://rpc.onyx.testnets.gno.land:443
VITE_REALM=gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
VITE_REALM_ADDR=g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2
VITE_GAS_FEE=300000
VITE_GAS_WANTED=300000000
VITE_EXPLORER_URL=https://onyx.testnets.gno.land
```

The gas values above are the project owner's deployment settings. They differ from the repository defaults (`1000000` and `30000000`), so state them explicitly in the hosting configuration rather than relying on defaults. If a transaction fails with an out-of-gas or insufficient-fee error, raise both values together.

These values are deployment-specific.

Vite variables prefixed with `VITE_` are exposed to the browser bundle. Never store private keys, wallet secrets, passwords, or other sensitive credentials in frontend environment variables.

If the realm is redeployed to another path or network, update the corresponding configuration and verify that the frontend points to the intended deployment.

## 12.7 Deployment Verification

After deploying the contracts and frontend, verify the application systematically.

### Contract Verification

Check that:

- The pure package is accessible.
- The persistent realm is accessible.
- The realm uses the expected package.
- Market queries return valid results.
- Oracle queries return the expected information.
- Supported public entry points are available.
- The deployment is on the intended network.

The documented read-only methods include:

- `MarketCount()`
- `MarketJSON(id, height)`
- `PositionJSON(id, user, height)`
- `OracleJSON(id, height)`
- `PreviewSupplyShares`, `PreviewWithdrawShares` and `PreviewBorrowShares`
- `RealmAddress()`

### Frontend Verification

Check that:

- The deployed application loads correctly.
- The configured network is correct.
- Adena can connect successfully.
- Market information loads from the realm.
- Oracle information is displayed correctly.
- Transaction inputs are validated.
- Users can authorize supported transactions.
- Transaction success and failure states are displayed accurately.

### End-to-End Verification

Where possible, repeat the core lending lifecycle on the deployed testnet:

1. Create a market.
2. Supply GNOT.
3. Deposit supported GRC20 collateral.
4. Borrow GNOT.
5. Repay the borrowing.
6. Withdraw eligible collateral.
7. Withdraw supplied liquidity.

The verification should use testnet assets only.

## 12.8 Updating Contracts

Contract changes should be tested before being published to the network.

A responsible update workflow includes:

1. Review the intended source changes.
2. Run the pure package tests.
3. Run the realm tests.
4. Run static verification.
5. Review changes to public interfaces and persistent state.
6. Deploy to a suitable test environment.
7. Verify the updated realm behaviour.
8. Update the frontend configuration or integration code if necessary.
9. Update the documentation to reflect the deployed implementation.

Changes to persistent realm logic require particular care because existing market and user state may depend on the previous implementation.

Developers should not assume that publishing updated source code automatically migrates or safely preserves existing persistent state.

Changing the contract source also changes which files the verification manifests describe, so regenerate and re-verify them with the repository's tools.

The actual upgrade and migration behaviour must be evaluated against Gno.land's deployment model and the current realm implementation.

## 12.9 Operational Considerations

Operating a lending protocol involves more than deploying contracts and hosting a frontend.

Important operational considerations include:

### Network Availability

The application depends on the availability of the Gno.land RPC endpoint.

RPC interruptions may prevent users from reading market information or submitting transactions.

### Oracle Availability

Markets depend on valid oracle information.

Reporter availability, quorum requirements, and price freshness can affect the ability to perform price-dependent operations.

### Market Liquidity

Borrowing and withdrawal availability depend on the actual liquidity and accounting state of each market.

### Frontend Configuration

Incorrect network, realm, or transaction configuration can prevent the frontend from interacting with the intended deployment.

### Monitoring and Incident Response

Developers should monitor application availability, transaction failures, oracle conditions, and unexpected protocol behaviour.

A process should exist for investigating reported bugs and communicating known issues to users.

### Security Reviews

Contract changes and integrations should be reviewed carefully, especially when they affect accounting, access control, oracle validation, collateral handling, or liquidation.

Cribb remains unaudited experimental testnet software.

## 12.10 Windows Setup Guide

Cribb can be developed on Windows without requiring Docker.

The following setup provides a basic development environment.

### Step 1 — Install Go

Install the Go version required by the project and verify the installation:

`go version`

### Step 2 — Install the Gno Toolchain

Build the official Gno v1.8.0 release from source, as described in `contracts/VERIFY_WINDOWS.md`:

`git clone --branch v1.8.0 --depth 1 https://github.com/gnolang/gno.git`

`go build -o C:\gno-toolchain\bin\gno.exe .\gnovm\cmd\gno`

Set `GNOROOT` to the checkout and add the `bin` folder to `PATH`, then verify:

`gno version`

A source build prints `develop`, which is normal. If you will deploy, build `gnokey` the same way and check it with `gnokey version`. Python 3 is also needed for the repository's check scripts.

These Windows commands were validated on Linux, and the repository does not record a Windows run of the raw commands.

### Step 3 — Clone the Repository

Open Command Prompt and run:

`git clone https://github.com/samuelegin/Cribb-Finance.git`

Navigate to the project:

`cd Cribb-Finance`

### Step 4 — Verify Contract Packages

Navigate into the contracts directory:

`cd contracts`

Run the two `gno test -v` commands from the Contract Setup section.

### Step 5 — Install Frontend Dependencies

Navigate to the frontend directory:

`cd ..\frontend`

Install the dependencies:

`npm install`

`npm test`

### Step 6 — Configure the Frontend

Configure the required Vite environment variables for the intended network.

For the current Onyx deployment, use the values documented in the Environment Variables section. Never commit a populated `.env` file.

### Step 7 — Start the Frontend

Run:

`npm run dev`

Open the local address displayed by Vite.

### Step 8 — Connect Adena

Install or open Adena and configure it for the Gno.land Onyx testnet.

Connect the wallet to the Cribb application.

Use testnet assets when experimenting with protocol operations.

### Step 9 — Build for Production

When ready to verify the production frontend build, run:

`npm run build`

Confirm that the build completes and produces the expected `dist/` directory.

## 12.11 Deployment Safety Checklist

Before publishing a new deployment, verify:

- The intended network and chain ID.
- The correct pure package and realm paths.
- The deployment account and permissions.
- The relevant contract tests.
- The frontend environment variables.
- The RPC endpoint.
- The wallet connection.
- The public realm query interfaces.
- The core lending lifecycle.
- That the realm's imported packages exist on the target network.
- The `-simulate only` dry run.
- The documentation and deployment records.

Never publish private keys or wallet recovery information in source code, environment variables exposed to the browser, logs, or public repositories.

## 12.12 Summary

Cribb's deployment architecture separates Gno.land smart contract deployment from frontend hosting.

The pure package and persistent realm provide the on-chain lending infrastructure, while the React and Vite frontend provides the user-facing application.

Reliable deployment requires correct network configuration, contract verification, wallet integration, frontend build checks, and continued operational monitoring.

The current deployment targets Gno.land Onyx testnet and should be treated as experimental rather than production-ready.

## Automated oracle updater (experimental, not yet deployed)

An off-chain cron job in `updater/` can submit GnoSwap ORACLE-grade TWAP prices through the existing reporter mechanism. It sends nothing by default, uses mainnet GnoSwap data as a reference, and cannot verify the observation time of a price. On-chain oracle rules are unchanged. See `updater/README.md`.
