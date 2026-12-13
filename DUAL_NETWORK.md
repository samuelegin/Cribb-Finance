# Dual-network support: Gno Mainnet and Onyx Testnet

Status: implemented and unit-tested. **Gno Mainnet is not claimed to be operational**: the mainnet realm was uploaded and was awaiting package approval at the last check, no mainnet market is known to exist, and no mainnet oracle source has been verified. Cribb is not audited.

## Frontend

- `frontend/src/lib/networks.js` is the only place with chain ids, RPC URLs, realm paths, realm addresses, explorer URLs and deployment status. Env overrides are validated; invalid values fail closed. Chain ids cannot be overridden.
- `activeNetwork.js` holds the network the **app** is pointed at (selector in the header, remembered per browser, default Onyx). `walletNetwork.js` decides whether the app may read or transact: wallet chain, selected network and the RPC's own chain id must all agree.
- Every RPC and contract function takes the network as an explicit argument (`rpc.js`, `cribb.js`); there is no module-level RPC or realm. Before reading from a network, its RPC's reported chain id is checked against the network's chain id.
- Wallet: the connected chain id comes from `GetAccount()` only. `SwitchNetwork` is feature-detected; after it returns, the chain id is re-read and a switch is only reported when it changed. If Adena cannot switch from a website, the user is told to switch in Adena. External changes are detected through Adena's `changedAccount`/`changedNetwork` events when present, and by polling `GetAccount()` (5 s and on tab focus) regardless.
- Transactions: `sendCall` verifies wallet chain === selected network and RPC chain === selected network immediately before signing; otherwise nothing is sent and nothing is redirected. The signing panel names the network.
- Token approvals use `verifiedRealmAddress`: the deployed realm's `RealmAddress` view must equal the address derived from the realm path and any configured address. A realm address is a function of its path, so the Onyx and mainnet realm addresses are identical only because the path is; the mainnet value is resolved from the deployment at runtime, not copied from Onyx configuration.
- Market state is held per network; switching clears it and discards late responses from the previous network. A mainnet realm that is not on-chain shows "deployment pending", never sample data.

## Updater

See `updater/README.md` section 10. Summary: `onyx-1`, `gnoland-1`, `dev`; separate asset files and verification records per network; TWAP-only on mainnet; network-specific reporter/signer variables; RPC chain id checked before any update; mainnet signing requires `DRY_RUN=false` **and** an exact `MAINNET_SIGNING_AUTHORIZATION` phrase, enforced at config load, signer construction and before each submit. `controlled-oracle/` still refuses anything but `onyx-1`/`dev`.

## Commands

```bash
# frontend (pure-logic tests; `npm ci` needs network access)
cd frontend && npm ci && npm test && npm run build
# updater
npm ci --prefix updater && npm test --prefix updater
# controlled oracle
npm run oracle:test
# run the app against a network (selector in the header; default is Onyx)
cd frontend && VITE_DEFAULT_NETWORK=mainnet npm run dev
# updater dry runs (no transaction can be sent while DRY_RUN is not exactly "false")
CHAIN_ID=onyx-1   RPC_URL=https://rpc.onyx.testnets.gno.land:443 REALM=gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb REPORTER_ADDRESS=g1... node updater/src/index.js
CHAIN_ID=gnoland-1 RPC_URL=https://rpc.gno.land REALM=gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb MAINNET_REPORTER_ADDRESS=g1... node updater/src/index.js   # idles: assets.mainnet.json has nothing enabled
```
