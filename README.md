# Cribb Finance

Permissionless, isolated GNOT lending markets on Gno.land: lenders supply native `ugnot`, borrowers post GRC20 collateral, each market has its own risk parameters, accounting and oracle state.

> **UNAUDITED. NOT PRODUCTION READY. NOT SAFE FOR REAL FUNDS. NOT DEPLOYED.**
> The only intended target is the Gno.land **Onyx testnet** (`onyx-1`). Never use this code on mainnet or with real funds. A successful testnet deployment or test is not evidence of financial safety.

> **Known open risk — oracle (deliberately deferred).** The reporter-based oracle is a trust assumption; first-price and price-manipulation risks remain; a thin quorum can cause denial of service; oracle failures can block borrowing, withdrawals and liquidations. It has not been changed and its improvement is deferred until testnet testing. Details: `contracts/SECURITY_NOTES.md`.

## Layout

| Path | What it is |
|---|---|
| `contracts/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` | Pure package (types and math) → on-chain `gno.land/p/g1faxqz4…006slm/cribb` |
| `contracts/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` | Realm (engine, oracle, GRC20 adapter, views) → on-chain `gno.land/r/g1faxqz4…006slm/cribb`; imports the pure package |
| `contracts/p/nt`, `contracts/p/moul`, `contracts/r/nt`, `contracts/r/test` | Vendored upstream packages and test token realms: **local test scaffolding only, never deployed** |
| `contracts/tools` | Verification helpers (manifest, static checks, mutation tests, source-unchanged check) |
| `frontend/` | React/Vite app (reads via JSON views, wallet via Adena) |
| `DEPLOYMENT_ONYX.md` | Onyx testnet preflight findings, exact commands, verification checklist, recovery |
| `STAGE_B_REPORT.md`, `README_STAGE_B.md` | Stage B delivery report (with a documentation-finalization update) and quick start |
| `contracts/STAGE_A_FINAL_AUDIT.md`, `INTEGRATION_REPORT_M03_v2.md`, `contracts/docs/milestone-01/` | **Historical** records, kept unchanged |

## Architecture (short)

The pure package holds stateless types and math. The realm holds all state; entry points authenticate, build an environment and call the engine, and panic on any error. Collateral moves through `gno.land/r/nt/grc20reg/v0` with the **Cribb realm address** as spender (`RealmAddress()`). Full description: `contracts/ARCHITECTURE.md`.

## Setup and tests

Requires Gno **v1.8.0** (`gno` on PATH, `GNOROOT` set to the v1.8.0 source), Python 3, Node 18+.

```
cd contracts
python tools/verify_manifest.py
python tools/verify_source_unchanged.py
gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb     # expect ok, 32 PASS
gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb     # expect ok, 60 PASS
python tools/stage_b_checks.py static
python tools/stage_b_checks.py mutate                              # 16/16 mutants caught
cd ../frontend && npm ci && npm test && npx vite build
```

Windows (CMD) specifics: `contracts/VERIFY_WINDOWS.md`. Do not use `gno test ./...` as the pass criterion.

## Deployment

Testnet only; see `DEPLOYMENT_ONYX.md`. In short: verify → simulate (`-simulate only`) → deploy the **pure package first**, wait until it is `live`, then the realm → verify with read-only queries. The deployer key must be the address `g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm` (namespace owner and hard-coded initial admin). Signing happens only on your machine with `gnokey`; never share a key or seed phrase.

## Status and verification

Verified locally (Linux, Gno v1.8.0) and, as reported by the owner, independently on Windows. Not verified: Onyx's deployed `grc20reg` API, on-chain rollback of failed token moves, `vm/qeval` envelope on a live node, Adena flows. Not audited by any third party.
