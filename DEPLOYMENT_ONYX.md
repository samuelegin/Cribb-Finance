# Cribb Finance — Onyx testnet deployment (preflight + runbook)

> **TESTNET ONLY. UNAUDITED. NOT PRODUCTION READY. NOT SAFE FOR REAL FUNDS.**
> Nothing in this file has been executed against Onyx. No transaction has been broadcast.
> A successful testnet deployment or test call is **not** evidence of financial safety.
> Never deploy this build to mainnet (`gnoland-1`). Never paste a private key or mnemonic anywhere.

## 0. Oracle decision (deliberately deferred)

The oracle is **unchanged** in this task and is intentionally not improved before testnet testing.
Treat all of the following as **open, known risks**:

- The reporter-based oracle is a **trust assumption**: whoever controls a quorum of reporters controls the price.
- **First-price and price-manipulation risks remain**: the first price has no baseline; colluding reporters can walk the price within the per-update band every block.
- **A thin quorum can cause denial of service** (e.g. one liar among two fresh reporters trips the breaker).
- **Oracle failures can block borrowing, collateral withdrawals and liquidations**, and bad debt can accumulate meanwhile.
- Single admin key and single reporter keys; no timelock or multisig.

Details: `contracts/SECURITY_NOTES.md`. For testnet experiments use a market quorum of at least 3.

## 1. Preflight findings (from the actual repository)

All paths are relative to the project root (the folder that contains `contracts/` and `frontend/`).

| Question | Finding | Evidence |
|---|---|---|
| Local dir, **pure** package | `contracts/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` (`gnomod.toml`, `types.gno`, `math.gno`, `math_test.gno`) | repository |
| Local dir, **realm** | `contracts/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` (10 production `.gno`, 7 test/filetest `.gno`, `gnomod.toml`) | repository |
| On-chain path, pure | `gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` | its `gnomod.toml` `module =` |
| On-chain path, realm | `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` | its `gnomod.toml` `module =` |
| Realm imports pure package? | **Yes** (`oracle.gno`, `market_args.gno`, `engine.gno`, `views.gno`, `actions.gno` import it as `pcribb`). **Deploy the pure package first.** The pure package imports nothing. | repository |
| Other imports of production realm code | stdlib: `chain`, `chain/banker`, `chain/runtime`, `chain/runtime/unsafe`, `strconv`, `strings`; on-chain: `gno.land/p/nt/grc20/v0`, `gno.land/r/nt/grc20reg/v0` | repository |
| Imports that exist **only in test files** | `gno.land/r/test/cribbtok`, `gno.land/r/test/cribbtok8` (local test token fixtures; **not** on Onyx, **not** to be deployed) | `grc20_integration_test.gno` |
| Who may deploy this path? | Only the owner of namespace `g1faxqz4…006slm`, i.e. an account **whose address is exactly `g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm`**. The realm also hard-codes this address as its initial admin (`cribb.gno`). Your Onyx key must be that address. | Gno docs (address namespaces); `cribb.gno` |
| Vendored `p/nt/*`, `p/moul/*`, `r/nt/grc20reg/v0`, `r/test/*` in `contracts/` | Local test scaffolding only. **Do not deploy them.** | `CHANGELOG.md`, `ARCHITECTURE.md` |
| Does `gno.land/p/nt/grc20/v0` exist on Onyx? | **Very likely, not verified by us.** Onyx launched with mainnet's package set (89 curated packages, byte-identical list to mainnet), and mainnet's own `wugnot` realm imports it. You verify it with query 5.4 below. | Gno blog (Onyx launch), docs |
| Does `gno.land/r/nt/grc20reg/v0` exist on Onyx, with the API the adapter uses? | **NOT VERIFIED.** It is in the same genesis set and several third-party Onyx projects say they use it, but no live query was possible in the environment that prepared this file (no network access to the RPC). The vendored local copy proves nothing about Onyx. **Gate: run queries 5.5 and 5.6 and compare before broadcasting.** The adapter was written against the Gno v1.8.0 source: `Get(key) *grc20.Token`, `Transfer(_ int, rlm realm, key, to, amount int64)`, `TransferFrom(_ int, rlm realm, key, from, to, amount int64)`. | see section 5 |
| Is there a wait/approval after `addpkg`? | **Yes.** Onyx enables a new package a few seconds after `addpkg`. Status: `vm/qpkgmeta_json` returns `"status":"live"` once enabled, `"inert"` until then, `"absent"` if nothing landed. If still `inert` after about a minute, ask on Discord; a refused package is explained at `https://gpas.latest.testnets.gno.land` (look up the exact package path). | Gno docs (getting-started, interact-with-gnokey) |
| Explorer / base URL | `https://onyx.testnets.gno.land` (gnoweb). Realm page: `https://onyx.testnets.gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` (appears after activation). | Gno docs and Onyx launch post |
| Node version vs. tested version | The package was tested on Gno **v1.8.0**. Onyx runs mainnet's code one release candidate ahead; its exact current version is **not known to us**. Record it (section 2) and compare. | Gno networks page |
| **Do test files get uploaded and type-checked on-chain?** | **UNRESOLVED — this is the main deployment risk found.** The docs say `addpkg` "uploads your package directory". The realm directory contains `*_test.gno` files that import `gno.land/r/test/cribbtok*`, which do not exist on Onyx, plus a filetest. If the chain compiles them, the realm `addpkg` would be rejected. If it stores them, they also inflate the storage deposit (100 ugnot per byte; the test files are about 145 kB of about 245 kB in the two directories). Mainnet's `wugnot` realm shows a `z0_filetest.gno` on-chain, so at least filetests are stored there. We could not find an authoritative statement for `_test.gno`. **Resolved by a free dry run: `-simulate only` (section 7).** | repository sizes; Gno docs |

## 2. Network configuration

| Item | Value |
|---|---|
| Network | Gno.land **Onyx testnet** (current official testnet; mainnet's code and package set, with a faucet) |
| Chain ID | `onyx-1` |
| RPC | `https://rpc.onyx.testnets.gno.land:443` |
| Explorer (gnoweb) | `https://onyx.testnets.gno.land` |
| Faucet | `https://faucet.gno.land` (pick the Onyx testnet). The Onyx launch post also lists `https://onyx.testnets.gno.land/faucet`. Rate-limited per address. |
| Status page | `https://status.onyx.testnets.gno.land` |

Use `-chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443` in **every** command below. The docs'
`rpc.latest.testnets.gno.land` alias also points at the current testnet, but this runbook pins Onyx explicitly so a future testnet rotation cannot silently retarget a transaction.

Windows (CMD) variables used below. Run from the folder that contains `contracts\`:

```bat
set CRIBB=C:\cribb\cribb-finance-stage-b
set NS=g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm
set CHAIN=onyx-1
set RPC=https://rpc.onyx.testnets.gno.land:443
set PURE_PATH=gno.land/p/%NS%/cribb
set REALM_PATH=gno.land/r/%NS%/cribb
set KEY=<your-gnokey-key-name>
cd /d %CRIBB%\contracts
```

Record the node you are talking to (also compare with the Gno version your tests ran on, v1.8.0):

```bat
curl https://rpc.onyx.testnets.gno.land/status
gnokey version
```

## 3. Wallet / key preparation (no secrets in this document)

- `gnokey` must run on your machine; the signing key never leaves it. The Gno docs list the Linux/macOS installer and WSL for Windows; since you already build `gno.exe` from source (`contracts/VERIFY_WINDOWS.md`), build `gnokey.exe` from the same checkout: `go build -o C:\gno-toolchain\bin\gnokey.exe .\gno.land\cmd\gnokey` (path from the Gno docs' gnokey build section). Prefer a checkout of the release tag that Onyx runs if you can determine it.
- Create or reuse a key. **The key's address must equal `g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm`.** If it does not, you cannot deploy under this namespace, and changing the namespace is out of scope (it would change the source: the admin constant and `realmPath` are hard-coded).
- List keys and compare addresses (shows addresses only, never secrets):

```bat
gnokey list
```

- **Never** run `gnokey export`, never paste a mnemonic into any chat, file or ticket. You will type the key's password locally when `gnokey` asks.
- If this is a throwaway testnet key, do not reuse its mnemonic for real funds.

## 4. Faucet funding and balance verification

1. Open `https://faucet.gno.land`, paste `g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm`, choose **Onyx**, submit. If rate-limited, wait out the cooldown.
2. Verify (read-only, no key needed):

```bat
gnokey query bank/balances/%NS% -remote %RPC%
gnokey query auth/accounts/%NS% -remote %RPC%
gnokey query auth/gasprice -remote %RPC%
```

3. The deploy costs **gas fee + a locked storage deposit (100 ugnot per stored byte)**. You need at least `TOTAL TX COST` from the simulation in section 7 for each of the two transactions, plus headroom. Do not size this from guesses; use the simulation.

## 5. Preflight gates (read-only; run before any broadcast)

### 5.1 Verify the package and the sources (no Gno needed)

```bat
python tools\verify_manifest.py
python tools\verify_source_unchanged.py
python tools\stage_b_checks.py static
python tools\stage_a_checks.py static
```

Expected: `manifest: OK (…)`, `source-unchanged: OK`, `static: OK`, `static: OK`.
`verify_source_unchanged.py` compares every code file (`.gno`, `.toml`, tools) with `MANIFEST_STAGE_B_VERIFIED.sha256` (the manifest you verified on Windows: 96/96) and prints the SHA-256 of each file in both deployment directories. Documentation files were edited after verification, so `MANIFEST.sha256` was regenerated; only code files must be unchanged.

### 5.2 Re-run the Gno tests (needs your Gno v1.8.0 toolchain)

```bat
gno test -v ./p/%NS%/cribb
gno test -v ./r/%NS%/cribb
python tools\stage_b_checks.py mutate
```

Expected: pure `ok` (32 PASS), realm `ok` (60 PASS, 0 FAIL), `mutate: OK` with all 16 mutants caught. Do not use `gno test ./...` as the criterion (see `VERIFY_WINDOWS.md`).

### 5.3 Confirm the address and balance

`gnokey list` shows `g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm` for `%KEY%`, and `bank/balances` shows enough `ugnot` (section 4).

### 5.4 Verify `gno.land/p/nt/grc20/v0` exists on Onyx

```bat
gnokey query vm/qpkgmeta_json -data "gno.land/p/nt/grc20/v0" -remote %RPC%
gnokey query vm/qfile -data "gno.land/p/nt/grc20/v0" -remote %RPC%
```

Expect `"status":"live"` and a file list including `token.gno`.

### 5.5 Verify `gno.land/r/nt/grc20reg/v0` exists on Onyx

```bat
gnokey query vm/qpkgmeta_json -data "gno.land/r/nt/grc20reg/v0" -remote %RPC%
gnokey query vm/qrender -data "gno.land/r/nt/grc20reg/v0:" -remote %RPC%
```

Expect `"status":"live"` and either a list of tokens or `No registered token.`. `absent` or an error means **STOP** (only `grc20_adapter.gno` would need to change, which is a code change requiring re-verification).

### 5.6 Verify the registry API matches what the adapter calls

```bat
gnokey query vm/qfuncs -data "gno.land/r/nt/grc20reg/v0" -remote %RPC% > onyx_grc20reg_funcs.txt
gnokey query vm/qfile -data "gno.land/r/nt/grc20reg/v0/grc20reg.gno" -remote %RPC% > onyx_grc20reg_source.txt
```

Check that `Get(key string)`, `Transfer(_ int, rlm realm, tokenKey string, to address, amount int64)` and `TransferFrom(_ int, rlm realm, tokenKey string, from, to address, amount int64)` exist with these parameter shapes, and compare the source with the vendored copy `contracts\r\nt\grc20reg\v0\grc20reg.gno` (for example `fc onyx_grc20reg_source.txt contracts\r\nt\grc20reg\v0\grc20reg.gno`; the first line of the query output carries a `data:` prefix, other differences deserve review). **Any API or semantic difference means STOP.** Keep both output files with the deployment record.

## 6. Required deployment order

1. Pure package `gno.land/p/…/cribb`.
2. Wait until it reads `"status":"live"` (section 9).
3. Realm `gno.land/r/…/cribb`.
4. Wait until the realm reads `"status":"live"`.
5. Only then any call to the realm.

## 7. Deployment commands (broadcast only after every gate above passed)

The commands upload the directories **exactly as verified, test files included**. They do not change any file.

### 7.1 Dry run first: measure gas and storage, nothing is sent

`-simulate only` does not execute on-chain, does not use your account sequence, and prints `GAS USED`, `STORAGE FEE`, `TOTAL TX COST` and a suggested gas/fee. The starting values here (100,000,000 gas, 100,000ugnot fee at the 1 ugnot / 1000 gas floor) are only simulation inputs; if `auth/gasprice` shows a higher price, raise the fee proportionally. If the simulation reports out-of-gas, raise `-gas-wanted` (and the fee with it) and repeat.

```bat
gnokey maketx addpkg ^
  -pkgpath "%PURE_PATH%" ^
  -pkgdir ".\p\%NS%\cribb" ^
  -gas-wanted 100000000 -gas-fee 100000ugnot ^
  -chainid %CHAIN% -remote %RPC% ^
  -simulate only ^
  %KEY%
```

Simulating the realm before the pure package is live may fail on the missing import; that is expected, so simulate the realm after step 2 of section 6 (or accept the "package not found" result for `gno.land/p/…/cribb` as expected, but never any other import error).

```bat
gnokey maketx addpkg ^
  -pkgpath "%REALM_PATH%" ^
  -pkgdir ".\r\%NS%\cribb" ^
  -gas-wanted 100000000 -gas-fee 100000ugnot ^
  -chainid %CHAIN% -remote %RPC% ^
  -simulate only ^
  %KEY%
```

Write down for each: `GAS USED`, the suggested gas and fee, `STORAGE DELTA`, `STORAGE FEE`, `TOTAL TX COST`.
Per the Gno docs, use the **suggested** gas (it includes a 5 % margin) and the printed fee plus 1 ugnot for the broadcast.

### 7.2 Broadcast the pure package

Replace `<GAS>`, `<FEE>` and `<DEPOSIT>` with the values from your own simulation (`<DEPOSIT>` a little above `STORAGE FEE`, via `-max-deposit`, which caps what the chain may lock):

```bat
gnokey maketx addpkg ^
  -pkgpath "%PURE_PATH%" ^
  -pkgdir ".\p\%NS%\cribb" ^
  -gas-wanted <GAS> -gas-fee <FEE>ugnot ^
  -max-deposit <DEPOSIT>ugnot ^
  -chainid %CHAIN% -remote %RPC% ^
  %KEY%
```

By default `gnokey` simulates first and refuses to send if the simulation fails. `gnokey` asks for your key password locally. Success prints `OK!`, `HEIGHT`, `TX HASH`, `PKGPATH`. **Record them now (section 10).**

### 7.3 Wait for activation (section 9), then broadcast the realm

```bat
gnokey maketx addpkg ^
  -pkgpath "%REALM_PATH%" ^
  -pkgdir ".\r\%NS%\cribb" ^
  -gas-wanted <GAS> -gas-fee <FEE>ugnot ^
  -max-deposit <DEPOSIT>ugnot ^
  -chainid %CHAIN% -remote %RPC% ^
  %KEY%
```

## 8. If the simulation rejects the directories because of test files (owner decision required)

If `-simulate only` on the full directories fails and the error points at a `_test.gno` or `_filetest.gno` file (for example an unresolvable `gno.land/r/test/cribbtok` import), **stop**. Do not edit any file. The only change we consider is uploading the production-only file set: the same files minus `*_test.gno` and `*_filetest.gno`, and **no line of any file changed**. This is a different upload than the one tested, so it needs your explicit decision and a recorded hash list:

```bat
python tools\make_deploy_staging.py %CRIBB%\deploy-staging
```

The script refuses to run if any copied file differs from the verified manifest and prints the hash of each file it copied and each test file it omitted. Re-run sections 7.1 to 7.3 with `-pkgdir` pointing to `%CRIBB%\deploy-staging\p\%NS%\cribb` and `%CRIBB%\deploy-staging\r\%NS%\cribb`, and record in section 10 that the production-only set was deployed. Note that the on-chain package will then not contain the test files, so on-chain source will not byte-match the full directory.

If instead the simulation succeeds, the full directories are deployable as they are; expect the larger storage deposit and record it.

## 9. Verify packages on-chain and check activation

```bat
gnokey query vm/qpkgmeta_json -data "%PURE_PATH%" -remote %RPC%
gnokey query vm/qpkgmeta_json -data "%REALM_PATH%" -remote %RPC%
```

`"status":"live"` = enabled. `"inert"` = uploaded, waiting for activation (normally a few seconds). `"absent"` = nothing landed at that path (the transaction failed or targeted a different path). Repeat every ~10 seconds for about a minute. A package the approver refused still reads as waiting; look the exact path up at `https://gpas.latest.testnets.gno.land`, and ask on Discord (`https://discord.com/invite/gnoland`) if it is still `inert` after a minute. Do not call the realm before it is `live`.

Verify the uploaded contents:

```bat
gnokey query vm/qfile -data "%PURE_PATH%" -remote %RPC%
gnokey query vm/qfile -data "%REALM_PATH%" -remote %RPC%
gnokey query vm/qfuncs -data "%REALM_PATH%" -remote %RPC%
gnokey query vm/qstorage -data "%REALM_PATH%" -remote %RPC%
```

Check that the file lists match what you uploaded (or the staging set, if section 8 was used), that `qfuncs` lists the exported functions (`CreateMarketSimple`, `MarketCount`, `RealmAddress`, …) and note `storage` / `deposit`. Browse `https://onyx.testnets.gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`.

## 10. Deployment record (fill in as you go; never record keys)

| Field | Pure package | Realm |
|---|---|---|
| Deployment date (UTC) | | |
| Package path | `gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` | `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |
| Local source dir | `contracts/p/g1faxqz…/cribb` | `contracts/r/g1faxqz…/cribb` |
| File set uploaded (full dir / production-only) | | |
| `MANIFEST.sha256` SHA-256 (`certutil -hashfile contracts\MANIFEST.sha256 SHA256`) | | |
| `verify_source_unchanged.py` output saved? | | |
| `-simulate only` output (gas used, storage fee, total) | | |
| Broadcast gas-wanted / gas-fee / max-deposit | | |
| TX HASH | | |
| Block HEIGHT | | |
| `vm/qpkgmeta_json` status and time first seen `live` | | |
| Onyx node version (`/status`) and `gnokey version` | | |
| `gno version` used for the preceding tests | | |
| Output files saved (`onyx_grc20reg_*.txt`, queries) | | |
| Notes / errors | | |

Only fill TX HASH and HEIGHT from real `gnokey` output. Do not claim a deployment succeeded until `vm/qpkgmeta_json` reads `live`.

## 11. Post-deployment verification checklist (read-only first)

Mark each item only after you saw the real output.

- [ ] Pure package is published and available: `vm/qpkgmeta_json` → `live`; `vm/qfile` lists the expected files.
- [ ] Realm is published and activated: `vm/qpkgmeta_json` → `live`.
- [ ] `Render("")` works:

```bat
gnokey query vm/qrender -data "%REALM_PATH%:" -remote %RPC%
```

Expect a Markdown overview with zero markets.

- [ ] `MarketCount()` works (a non-crossing function: use `vm/qeval`, not `maketx call`):

```bat
gnokey query vm/qeval -data "%REALM_PATH%.MarketCount()" -remote %RPC%
```

Expect `0` (`(0 uint64)`).

- [ ] `RealmAddress()` returns the expected address:

```bat
gnokey query vm/qeval -data "%REALM_PATH%.RealmAddress()" -remote %RPC%
```

Expected: **`g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2`**. This matches the realm-address fixture used in the frontend tests (`frontend/tests/fixtures/realm_address.txt`) and an independent offline derivation (SHA-256 of `pkgPath:<path>`, bech32 `g`), checked against the known on-chain address of `gno.land/r/gnoland/wugnot`. A different value means the realm is at a different path than intended: stop.

- [ ] Registry knows a collateral token, and its decimals (replace the key if you use another token; the key format is `gno.land/r/<path>.<SYMBOL>`):

```bat
gnokey query vm/qrender -data "gno.land/r/nt/grc20reg/v0:" -remote %RPC%
gnokey query vm/qrender -data "gno.land/r/nt/grc20reg/v0:gno.land/r/gnoland/wugnot.wugnot" -remote %RPC%
```

The second command prints the token's symbol, **decimals** and supply. `gno.land/r/gnoland/wugnot.wugnot` is only a *candidate* (it was seen in third-party projects and in the Gno docs' `wugnot` examples; it is unverified here). Use whatever token the registry actually lists. Its decimals must equal `collateralDecimals` below.

- [ ] `CreateMarketSimple` can be called with valid test arguments (state-changing: costs gas and a storage deposit; testnet only). The risk values below are the ones the repository's own tests use (`tCfg()` in `cribb_test.gno`), with `collateralDecimals` set to the token's real decimals and a quorum of 3. They are **test values, not financial recommendations**.

Argument order (from `market_args.gno`): `collateralTokenKey, ltvBps, liquidationThresholdBps, liquidationBonusBps, baseRateBps, slopeLowBps, slopeHighBps, kinkBps, reserveFactorBps, collateralDecimals, maxPriceAgeBlocks, maxPriceJumpBps, minDebtAssets, minOracleQuorum`.

```bat
gnokey maketx call ^
  -pkgpath "%REALM_PATH%" ^
  -func "CreateMarketSimple" ^
  -args "<TOKEN_KEY>" -args 7000 -args 8000 -args 500 ^
  -args 200 -args 800 -args 30000 -args 8000 ^
  -args 1000 -args <TOKEN_DECIMALS> ^
  -args 1000 -args 2000 -args 1000 ^
  -args 3 ^
  -gas-wanted <GAS> -gas-fee <FEE>ugnot ^
  -chainid %CHAIN% -remote %RPC% ^
  -simulate only ^
  %KEY%
```

Run it with `-simulate only` first; if it passes, run again without that line. Success returns the new market id (expected `1`). Then verify:

```bat
gnokey query vm/qeval -data "%REALM_PATH%.MarketCount()" -remote %RPC%
```

Expect `1`. A failure such as `cribb: invalid GRC20 registry key`, a not-registered error or a decimals mismatch is a legitimate adapter/registry result, not necessarily a deployment fault; record it verbatim.

- [ ] Further read-only checks once a market exists: `MarketJSON(1, <height>)`, `OracleJSON(1, <height>)` (see `frontend/docs/ABI.md`; uint64 arguments are bare numbers, addresses and strings are quoted and, in CMD, need `\"` inside `-data`).
- [ ] Not yet tested anywhere: on-chain rollback of a failed token move, the `vm/qeval` envelope parsed by the frontend, Adena flows. Treat each as unverified until observed.

## 12. Recovery steps

| Symptom | What to do |
|---|---|
| Simulation fails before sending (default `-simulate test`, or `-simulate only`) | Nothing was charged. Read the error. `gas used … exceeds gas wanted` → raise `-gas-wanted` and the fee with it. `insufficient fees` → raise `-gas-fee` (price may have risen; `auth/gasprice`). `not enough deposit … requires N ugnot` → raise `-max-deposit`. Unauthorized/namespace error → the key is not `g1faxqz4…006slm`: stop, do not change the namespace. Import not found for `gno.land/r/test/…` → section 8. Import not found for `gno.land/p/…/cribb` while simulating the realm → the pure package is not live yet. Any other missing import (`grc20`, `grc20reg`) → STOP and report; do not edit code to get around it. |
| Out of funds | Request again at the faucet (rate-limited), re-check `bank/balances`. |
| Transaction included but failed | The fee is charged, nothing is deployed (`vm/qpkgmeta_json` stays `absent`). Fix the cause from the error text and resend; copy the failed TX HASH into the record. |
| Package stays `inert` for more than about a minute | Look the exact path up at `https://gpas.latest.testnets.gno.land`; ask on Discord. Do not redeploy to the same path blindly. |
| Package refused or wrong content already `live` | A package path cannot be re-uploaded with different content as far as we know (not verified). A corrected build would need new source, re-verification of everything in section 5 and probably a new path; `RealmAddress()` and the admin constant are tied to the path, so that is a code change outside this runbook. Do not proceed without a new decision. |
| Wrong network by accident | Every command pins `-chainid onyx-1` and the Onyx RPC; a chain-id mismatch is rejected. **Never** substitute `gnoland-1` or `https://rpc.gno.land`. |
| `RealmAddress()` ≠ `g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2` | Wrong path or wrong build: stop and compare `vm/qfile` output with the repository. |
| Lost the TX hash | It is in the `gnokey` output you copied; otherwise look up the deployer account's recent transactions in the explorer or tx-indexer, and note in the record that the hash was recovered afterwards. |

## 13. Things this runbook does not claim

- It does not claim the oracle is secure, the contracts are audited, or Cribb is safe for real funds.
- It does not claim Onyx has the registry API the adapter needs: that is gate 5.6.
- It does not claim the Gno tests were re-run in the environment that prepared it (no Gno toolchain was available there); that is gate 5.2 on your machine.
- The Windows results (96/96 manifest, pure tests, realm 60 PASS, static checks, mutations) were **reported by the owner**; their raw output is not part of this package.
