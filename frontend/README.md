# Cribb Finance — frontend (Stage B ABI)

> **Documentation note.** The "Behaviour (bound to the Stage A realm …)" list further down is the Stage A text and is kept for history; against the Stage B realm the app also reads positions, risk parameters and price through the JSON views and can create markets (`docs/ABI.md`, `docs/REALM_GAPS.md`). For Onyx set `VITE_GNO_CHAIN_ID=onyx-1` and `VITE_GNO_RPC_URL=https://rpc.onyx.testnets.gno.land:443` (the realm path defaults to `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`; set `VITE_REALM_ADDR` only as a fallback, the app reads the spender address from `RealmAddress()`). Not yet run against a live node or Adena. The realm is not deployed until `../DEPLOYMENT_ONYX.md` has been carried out.


> Stage B: bound to the Stage B realm in `../contracts` (views, `CreateMarketSimple`, GRC20 adapter). See `docs/ABI.md` and `docs/REALM_GAPS.md`. Not run against a live node or Adena. Against a Stage A realm the app falls back to the `Render` overview.

React + Vite + Tailwind v4. Visual design unchanged from the delivered frontend.

## Setup
```
npm install
cp .env.example .env     # set VITE_GNO_CHAIN_ID and VITE_GNO_RPC_URL (required), VITE_REALM_ADDR for collateral deposits
npm run dev              # or: npm run build && npm run preview
npm test                 # unit tests (helpers, wallet error handling, network guard)
```

## Network configuration (no guessed defaults)
| Var | Required | Meaning |
|---|---|---|
| `VITE_GNO_CHAIN_ID` | yes | Onyx chain id; must equal what Adena reports **and** what the RPC `status` returns |
| `VITE_GNO_RPC_URL` | yes | Onyx HTTP RPC (needs browser CORS) |
| `VITE_REALM` | yes | Realm pkg path (default is the path named in the Milestone 01 README; **no realm is deployed there from the supplied source**) |
| `VITE_REALM_ADDR` | for collateral deposit | realm `g1…` address used as GRC20 `Approve` spender |
| `VITE_EXPLORER_URL`, `VITE_GAS_FEE`, `VITE_GAS_WANTED` | no | tx links / gas |

## Behaviour (bound to the Stage A realm in `../contracts`)
- **Wallet**: real Adena (`AddEstablish`, `GetAccount`, `SwitchNetwork`, `DoContract`); no extension / locked / rejected / wrong network handled; account & network change events.
- **Reads**: `vm/qfile` probe, then `Render("")` via `vm/qeval`, parsed strictly (`src/lib/render.js`): markets, supplied, borrowed, reserves, cash, bad debt, paused / oracle-tripped / has-price flags, available liquidity (= max(0, supply − borrow), as the realm defines it). Native GNOT balance via ABCI `bank/balances`.
- **Writes** (names, arg order, payability asserted against the realm source): `Supply`, `Withdraw`, `DepositCollateral`, `WithdrawCollateral`, `Borrow`, `Repay`, `Liquidate`. Success is shown only after the transaction is found on-chain without a DeliverTx error; the realm's `cribb: …` panic text is shown to the user.
- **Not available (exact reasons in `docs/REALM_GAPS.md`)**: positions/health factor, risk parameters, price, rates, market creation, and (on Stage A) all collateral flows. These show "—"/disabled with the reason; nothing is simulated.
- **Slippage**: the realm needs share totals to compute guards and does not export them; the UI requires an explicit acknowledgement and sends `0` / max-uint64 guards. Collateral amounts are entered in token base units (decimals are not exported).
- `npm test` runs 44 tests, including ABI-vs-realm-source checks and parsing of real VM output fixtures (needs `../contracts`). `VITE_REALM_ADDR` is now only a fallback: the spender address comes from the realm's `RealmAddress()`.
