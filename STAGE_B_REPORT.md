# Cribb Finance -- Stage B report

> ### Update — documentation finalization and Onyx deployment preparation
> The sections below are the original Stage B report and are kept as written. Changes since then:
> - **Owner-reported Windows verification:** manifest 96/96 present and valid; pure Gno tests passed; realm Gno tests 60 passed; Stage B static checks passed; all mutations shown in the supplied Windows output caught; frontend tests and Vite build previously reported passing. The raw Windows output is not part of this package. Section 4's item "Owner re-run on Windows" is therefore **owner-reported done**; "external audit" and "deployment" are not.
> - **No contract, oracle or test code was changed** by the documentation task. Docs were reconciled; `MANIFEST.sha256` was regenerated and `MANIFEST_STAGE_B_VERIFIED.sha256` preserves the verified manifest (`tools/verify_source_unchanged.py` shows all code files identical).
> - **Oracle decision:** deliberately **not** modified; improvements deferred until testnet testing. Reporter-based oracle remains a trust assumption; first-price and price-manipulation risks remain; thin quorum can cause denial of service; oracle failures can affect borrowing, withdrawals and liquidations. Testnet experimentation is not proof of financial safety.
> - **New preflight findings** (`DEPLOYMENT_ONYX.md`): (1) the realm imports the pure package, so deploy pure first; (2) the deployer address must equal the namespace address `g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm`, which is also the hard-coded initial admin; (3) the realm directory's `_test.gno` files import test-only realms that do not exist on Onyx: whether `addpkg` stores or compiles test files is unresolved and is settled by a free `-simulate only` dry run; (4) `gno.land/r/nt/grc20reg/v0` on Onyx and the API the adapter calls remain **unverified** until live queries are run; (5) Onyx's exact Gno version is unknown, the tests ran on v1.8.0.
> - **Status:** NOT deployed. NOT audited. NOT production ready. NOT safe for real funds.


## 1. Where the project actually stood
The upload (`files.zip`) contained only `cribb-finance-m03-v2.zip` + `INTEGRATION_REPORT.md`: the Stage A realm (manifest verified, byte-identical to Stage A) and the M03 frontend. **None of the Stage B work existed**: `productionResolver` still returned the fail-closed resolver; there were no getters, no primitive `CreateMarket`, no Stage B tests/docs. (No `REALM_GAPS.md` in `contracts/`; the one in `frontend/docs` listed gaps G1-G6.) Work therefore started at objective 1.

## 2. Completed before this session
Stage A (per-call resolver plumbing, payment-path hardening, 43 realm / 32 pure tests, owner-verified on Windows) and the M03 frontend (24 tests) -- reproduced here: manifest OK, pure `ok`, realm 43 PASS / 0 FAIL on Gno v1.8.0.

## 3. Completed now
1. **GRC20 adapter** (`grc20_adapter.gno`) over `grc20reg`; real-token integration tests (create market, deposit/withdraw with real allowances/balances, borrow + liquidate moving real tokens, token-issuer burn halting the market).
2. **Getters** (`views.gno`): `MarketCount`, `MarketJSON`, `PositionJSON`, `OracleJSON`, three `Preview*Shares`, `RealmAddress`. State-neutral (tested), previews equal the real entry points on non-trivial share prices.
3. **`CreateMarketSimple`**: 14 primitive args; blocker confirmed in VM source (`convertArgToGno` rejects structs); uint8 wraparound closed and tested (264 does not become 8).
4. **Oracle**: reviewed, 4 adversarial tests, `OracleJSON` monitoring view. **Not a security upgrade** (see 5).
5. **Frontend**: ABI map, strict parsers, typed qeval args, guards from previews, position card, repay-full helper, realm address from the realm, `CreateMarketSimple` form with key validation shared/tested with Go; 24 -> 44 tests; `vite build` OK.
6. **Tests/mutations**: realm 43 -> 60, 16 mutants (each caught by its named test, run in isolation). Two weak tests and one framework limitation were found and fixed along the way (see CHANGELOG/BUILD_STATUS).
7. **Docs/packaging**: BUILD_STATUS, CHANGELOG, SECURITY_NOTES, ARCHITECTURE, `docs/ABI.md`, `docs/REALM_GAPS.md`, `STAGE_A_DIFF.md`, manifests, this ZIP.

## 4. Unfinished / blocked (precise)
- Secure oracle: no verified on-chain price source to integrate; trust remains the reporter set (see 5). Not implemented rather than invented.
- Onyx's deployed registry path/API (`gno.land/r/nt/grc20reg/v0`) is unverified; only `grc20_adapter.gno` would change.
- On-chain rollback of token moves after a panic: unverified (unit-test VM does not model it).
- `vm/qeval` envelope on a live node, Adena with the new calls: unverified.
- No liquidation preview (`minCollateralOut` = 0 with acknowledgement).
- Owner re-run on Windows; external audit; deployment (explicitly out of scope).

## 5. Security concerns
1. Thin oracle quorum: one liar among 2 fresh reporters trips the breaker (DoS); documented + tested. Absurd first price accepted. Colluding reporters can walk price 20%/block. Single admin key. Operate with quorum >= 3.
2. Permissionless collateral token choice: token realm author can burn/freeze; market halts via solvency check but is not repaired.
3. Atomicity of token moves relies on tx-level revert (unproven here).
4. Views take caller-supplied height (display only).
5. Vendored upstream code is unmodified (hashes in `contracts/VENDORED_UPSTREAM.sha256`) but unaudited by us; on a real chain the deployed versions apply.
6. Unaudited. Not production ready.

## 6. Commands and results (Linux, Gno v1.8.0 release binary, SHA-256 verified against the release CHECKSUMS)
| Command | Result |
|---|---|
| `python3 tools/verify_manifest.py` | OK |
| `gno test -v ./p/g1faxqz.../cribb` | ok, 32 PASS, 0 FAIL |
| `gno test -v ./r/g1faxqz.../cribb` | ok, 60 PASS, 0 FAIL |
| `python3 tools/stage_b_checks.py static` / `stage_a_checks.py static` | static: OK / static: OK |
| `python3 tools/stage_b_checks.py mutate` | baseline green; 16/16 caught |
| `npm test` (frontend) | 44 pass, 0 fail |
| `npx vite build` | OK |
Independent re-verification from the final ZIP (fresh directory) is recorded in `INDEPENDENT_VERIFICATION.txt` at the repo root of the ZIP.
