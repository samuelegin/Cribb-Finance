# Realm gaps (Stage B realm, r/g1faxqz…/cribb) — status after Stage B

Verified against the shipped source (`tests/abi-vs-realm.test.mjs`) and real VM output (`tests/fixtures`, `tests/views.test.mjs`).

| # | Stage A gap | Stage B status |
|---|---|---|
| G1 | No per-user read | **Closed**: `PositionJSON(marketId, user, asOfHeight)` |
| G2 | No market-config / price / share-totals read | **Closed**: `MarketJSON(marketId, asOfHeight)`, `OracleJSON`, `Preview{Supply,Withdraw,Borrow}Shares` |
| G3 | `Render(path)` ignores `path` | **Open, intentionally**: root `Render("")` format unchanged (the legacy parser and Stage A fallback depend on it); JSON views replace its role |
| G4 | `CreateMarket` takes a struct | **Closed**: `CreateMarketSimple` (14 primitive args). VM source confirms struct args are rejected by `convertArgToGno` |
| G5 | No GRC20 adapter | **Closed locally**: adapter over `gno.land/r/nt/grc20reg/v0`, tested with a real GRC20. **Unverified** against Onyx's deployed registry |
| G6 | Token Approve/BalanceOf API not fixed | **Partly**: the app uses the token realm's own `Approve(spender, amount)` / `BalanceOf(owner)` (upstream foo20 shape); tokens that differ cannot be approved from the app. Spender address now comes from `RealmAddress()` |

Remaining, exact: no liquidation preview view (`minCollateralOut` = 0 after user acknowledgement); `qeval` output envelope not checked on a live node; Adena flows not exercised with a live wallet.

## Update — documentation finalization / Onyx preflight (historical table above is unchanged)

Status of each item after the owner-reported Windows verification and the Onyx preflight (`../../DEPLOYMENT_ONYX.md`):

| # | Item | Current status |
|---|---|---|
| G1 | Per-user read | **Resolved** (`PositionJSON`) |
| G2 | Market-config / price / share totals | **Resolved** (`MarketJSON`, `OracleJSON`, `Preview*Shares`) |
| G3 | `Render(path)` ignores `path` | **Open, intentional** |
| G4 | `CreateMarket` takes a struct | **Resolved** (`CreateMarketSimple`) |
| G5 | GRC20 adapter | **Resolved locally; still OPEN against Onyx.** `gno.land/r/nt/grc20reg/v0` is part of Onyx's genesis package set (mainnet's list) according to Gno's launch notes, but its presence and exact API on Onyx are **not verified**; gate 5.5/5.6 in `DEPLOYMENT_ONYX.md` must pass before deployment |
| G6 | Token `Approve`/`BalanceOf` naming | **Partly resolved / open** for tokens whose realm uses other names |

Still open (none of these was changed or hidden):
- **G7 Oracle trust (deferred by decision):** reporter-based oracle is a trust assumption; first-price and price-manipulation risks; thin quorum can cause denial of service; oracle failures can block borrowing, withdrawals and liquidations. Not modified; improvements deferred until testnet testing.
- **G8 On-chain `addpkg` of test files (new, unresolved):** the realm directory contains `_test.gno` files importing `gno.land/r/test/cribbtok*`, which do not exist on Onyx. Whether `addpkg` stores or compiles them is not established; settled by `-simulate only` (`DEPLOYMENT_ONYX.md` sections 7-8).
- On-chain rollback of failed token moves; `vm/qeval` envelope on a live node; Adena flows with the new calls; no liquidation preview (`minCollateralOut` = 0 after user acknowledgement).
