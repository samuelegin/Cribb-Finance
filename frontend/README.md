# Cribb Finance — Frontend

Cribb Finance is an isolated lending protocol interface for Gno.land. This frontend connects to the deployed Cribb realm on the Onyx testnet.

> **Status:** Testnet application. Unaudited. Not production-ready. Not safe for real funds.

## Network configuration

Create or update the frontend `.env` file:

```env
VITE_GNO_CHAIN_ID=onyx-1
VITE_GNO_RPC_URL=https://rpc.onyx.testnets.gno.land:443
VITE_REALM=gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
VITE_REALM_ADDR=g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2
```

Do not commit private keys, seed phrases or other secrets.

## Run locally

From this directory:

```cmd
npm install
npm run dev
```

Use the local URL printed by Vite.

## Wallet

The application uses Adena for wallet connection and transaction signing.

A connected wallet does not guarantee that a market is usable. Operations depend on the deployed realm, market status, wallet balance, token allowance, collateral, debt and oracle state.

The frontend must not display a transaction as successful unless the wallet/chain flow confirms it.

## Market and oracle status

The current recorded Onyx state includes:

- WUGNOT Market 1: paused, with a stale recorded oracle price.
- GNS Market 2: created, but no oracle price has been submitted.

GNS Market 2 must not be presented as borrow-ready.

The native GnoSwap TWAP reader has been implemented and tested in the updater project, but automated price publication is disabled. The frontend must not imply that the updater is continuously publishing prices.

## Contract compatibility

The local contract source includes a Phase 1 debt-free collateral withdrawal fix. It has passed local tests but has not been deployed to Onyx.

The deployed realm still runs the previous contract code. Do not assume the frontend's local behaviour and the deployed contract's behaviour are identical for this change.

## Safety

This is an experimental testnet interface. Testnet interactions and local frontend tests do not establish protocol safety. Do not use real funds.

For contract security and deployment details, see `../contracts/SECURITY_NOTES.md` and `../contracts/DEPLOYMENT_ONYX.md`.