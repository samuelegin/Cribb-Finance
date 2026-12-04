# Cribb Finance — Milestone 02 (Isolated Lending Realm)

> **Status note (documentation finalization).** This README is the Milestone 02 README and is kept for history; its "NOT DEPLOYED / never compiled / `CreateMarket` fails closed" statements describe that milestone. Current state: Stage B (GRC20 adapter, getters, `CreateMarketSimple`) is implemented and tested on Gno v1.8.0; see `BUILD_STATUS.md` (Stage B section), `SECURITY_NOTES.md` and `../DEPLOYMENT_ONYX.md`. Still unaudited, not production ready, not safe for real funds; not yet deployed.


> **UNAUDITED. NOT PRODUCTION READY. NOT DEPLOYED. NOT APPROVED.**
> The Milestone 02 source and tests were written in an environment with **no Gno
> toolchain and no network**. **None of the Milestone 02 code has been compiled
> or executed by the author.** Milestone 01 (`p/.../cribb`) is byte-identical to
> the source you reported as passing 32/32 tests locally.

Permissionless, isolated GNOT lending on Gno.land (Onyx testnet): lenders supply
native `ugnot`; borrowers post GRC20 collateral and borrow `ugnot`; anyone can
create a market per collateral token; each market has its own risk parameters,
accounting, oracle state, reserves, bad debt and pause flag.

## Layout

```
cribb-finance/
├── gnowork.toml
├── README.md, ARCHITECTURE.md, SECURITY_NOTES.md, BUILD_STATUS.md
├── p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb/     Milestone 01 (unchanged)
│   ├── gnomod.toml, types.gno, math.gno, math_test.gno
├── r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb/     Milestone 02 realm
│   ├── gnomod.toml
│   ├── cribb.gno      admin constant, engine instance, init()
│   ├── actions.gno    crossing entry points + chain adapters (payable fns require IsUserCall)
│   ├── engine.gno     ALL lending/borrowing/liquidation/bad-debt logic   [added]
│   ├── oracle.gno     reporter registry, aggregation, circuit breaker
│   ├── storage.gno    state types, AVL access, invariants, snapshots
│   ├── tokens.gno     errors, NativeBank/CollateralToken interfaces       [added]
│   ├── render.gno     read-only overview
│   ├── actions_test.gno   action-level tests (real banker/OriginSend; fake collateral token)
│   ├── z_payable_intermediary_filetest.gno   real cross-realm intermediary rejected
│   └── cribb_test.gno realm tests (engine + fakes)
├── docs/milestone-01/   the Milestone 01 docs
└── tools/               Python helpers that produced expected numbers (not Gno)
```

Structural deviations: `engine.gno` and `tokens.gno` were added so the financial
logic is a testable engine that takes the chain environment as explicit inputs;
`actions.gno` is a thin layer over it. See ARCHITECTURE.md.

## Setup (Windows 10)

PowerShell:
```powershell
New-Item -ItemType Directory -Force -Path "C:\Users\user\gno-dev" | Out-Null
Expand-Archive -Path "$env:USERPROFILE\Downloads\cribb-finance-milestone-02.zip" -DestinationPath "C:\Users\user\gno-dev\" -Force
cd "C:\Users\user\gno-dev\cribb-finance"
```
CMD:
```bat
mkdir C:\Users\user\gno-dev
cd /d C:\Users\user\gno-dev
tar -xf "%USERPROFILE%\Downloads\cribb-finance-milestone-02.zip"
cd /d C:\Users\user\gno-dev\cribb-finance
```
(`tar` ships with Windows 10 1803+.) If you previously extracted Milestone 01 to
the same folder, extract Milestone 02 into a new folder or delete the old one.

## Tests

From `C:\Users\user\gno-dev\cribb-finance`:
```
gno test -v ./...
```
If `./...` does not walk both packages with your build, run them separately:
```
gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
```
Send back the **complete** output including compile errors, plus `gno version`.

## Status

Implemented (unverified): market creation, reporter registry + median oracle +
circuit breaker + governed recovery, supply/withdraw, collateral deposit/withdraw,
borrow/repay, partial liquidation, bad-debt write-off, pause, two-step admin
transfer, global native-balance backing checks, reentrancy lock, snapshot
rollback. **Blocked:** the production GRC20 adapter (see SECURITY_NOTES.md):
`CreateMarket` fails closed with `ErrTokenRegistryUnverified` until one exists.
