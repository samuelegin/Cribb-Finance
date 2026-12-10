# CHANGELOG

## Phase 1 audit fix: debt-free collateral exit (CONTRACT CODE CHANGED, NOT DEPLOYED)

- `engine.gno` `withdrawCollateral`: a position with **no debt** no longer requires an unpaused market or a usable oracle price. Before, an oracle outage (stopped updater, tripped breaker, lost quorum, never-priced market) or an administrator pause locked depositors' collateral even when they owed nothing. A position **with** debt is gated exactly as before (unpaused market, usable price, health factor >= 1 after the withdrawal).
- New `r/.../cribb/fundsafety_test.gno` (5 tests): debt-free exit under stale / tripped / paused / paused+stale / lost-quorum oracle; exit after repay in a broken market; exit in a never-priced market; failed collateral transfer during a bad-debt liquidation leaves no residue; failed or fee-skimming deposit credits nothing and releases the lock. The three exit tests were run against the UNFIXED code first and failed.
- Verified locally with the official Gno v1.8.0 binary: realm 65 PASS, 0 FAIL (was 60); `stage_b_checks.py mutate` 16/16 caught; two extra hand-made mutants of the fix caught. NOT redeployed: the Onyx realm still runs the previous code until you redeploy.
- Frontend: `oracleActionBlock` now blocks collateral withdrawal and liquidation when the price is known to be unusable, and never blocks a debt-free collateral withdrawal. Deploy the realm fix BEFORE relying on that behaviour on chain.
- `MANIFEST_STAGE_B_VERIFIED.sha256` is intentionally left as the historical reference; `verify_source_unchanged.py` now reports the changed files.

## Documentation finalization and Onyx deployment preparation (no contract or oracle code changed)

- Added `../DEPLOYMENT_ONYX.md` (preflight findings, runbook, verification checklist), `../README.md` (project root), `tools/verify_source_unchanged.py`, `tools/make_deploy_staging.py` (optional, owner-approved fallback), and `MANIFEST_STAGE_B_VERIFIED.sha256` (the manifest as owner-verified on Windows; kept as the reference for source integrity).
- Reconciled documentation: Stage B vs historical Stage A statements in `SECURITY_NOTES.md`, `STAGE_A_FINAL_AUDIT.md` (labelled historical, findings untouched), `BUILD_STATUS.md`, `VERIFY_WINDOWS.md`, `README.md`, `frontend/docs/REALM_GAPS.md`, `frontend/README.md`, `../STAGE_B_REPORT.md`, `../README_STAGE_B.md`.
- `MANIFEST.sha256` regenerated because documentation changed. Every `.gno` / `.toml` / tool source file is byte-identical to the verified package (`python tools/verify_source_unchanged.py`).
- Oracle: **not modified**; improvements deferred until testnet testing.


## Stage B -- GRC20 adapter, getters, primitive CreateMarket, oracle tests, frontend ABI (Gno v1.8.0, Linux)

### Added
- `grc20_adapter.gno`: `grc20Resolver` / `grc20Collateral` over `grc20reg.Get/TransferFrom/Transfer` (key validation, decimals 0-18, int64 range, balance/allowance pre-checks, negative-balance abort).
- `market_args.gno`: `CreateMarketSimple` (14 primitive args, decimals range-checked BEFORE the uint8 narrowing).
- `views.gno`: `MarketCount`, `MarketJSON`, `PositionJSON`, `OracleJSON`, `PreviewSupplyShares`, `PreviewWithdrawShares`, `PreviewBorrowShares`, `RealmAddress`. Read-only; take `asOfHeight` from the caller.
- Vendored upstream packages from the Gno v1.8.0 tag, unmodified (hashes in `VENDORED_UPSTREAM.sha256`): `p/nt/grc20/v0`, `p/nt/seqid/v0`, `p/nt/cford32/v0`, `p/nt/fqname/v0`, `p/moul/md/v0`, `p/nt/markdown/sanitize/v0`, `r/nt/grc20reg/v0` (test files omitted).
- Test fixture token realms `r/test/cribbtok`, `r/test/cribbtok8` (real `grc20` + real registry; Faucet/Burn exist only for tests; NOT part of any deployment).
- Tests: `grc20_integration_test.gno` (6), `views_test.gno` (7), `oracle_adversarial_test.gno` (4) => realm 43 -> 60 PASS lines.
- `tools/stage_b_checks.py` (16 mutants, run in isolation), `tools/gen_view_fixtures.py`, `tools/make_manifest.py`.

### Changed (Stage A files modified: exactly two)
- `actions.gno`: `productionResolver` body `unverifiedTokenResolver{}` -> `newGRC20Resolver(cur)` (2 lines + comment). A nil `Env.Tokens` still fails closed.
- `resolver_test.gno`: THREE assertions superseded on purpose, same strictness: `TestProductionResolverFailsClosed` (now asserts the adapter type, `ErrTokenKeyInvalid` for a malformed key and `ErrTokenNotRegistered` for an unregistered one), and the expected panic text in `TestActionCreateMarketFailsClosedWithProductionResolver` / `TestActionTokenEntryPointsFailClosedWithProductionResolver` (`ErrTokenRegistryUnverified` -> `ErrTokenKeyInvalid`). No test was removed. All other Stage A files are byte-identical (see `STAGE_A_DIFF.md`, `MANIFEST_STAGE_A.sha256`).
- `tools/stage_a_checks.py` untouched (its mutant 1 anchors on the Stage A body of `productionResolver`, so Stage B has its own script).

### Frontend (separate package dir `frontend/`)
- ABI map, strict view parsers, typed `qeval` arguments (numeric literal for uint64), `CreateMarketSimple` mapping, slippage guards from `Preview*`, position card, full-debt repay helper, realm address from `RealmAddress()`, error hints. Tests 24 -> 44.



## Packaging fix (v3)
- Reported: an extracted v3 folder lacked `tools/stage_a_checks.py`. The package built in this session
  contained it; the cause on the owner's side could not be determined from here. No script or protocol code
  was changed in this step. Added `MANIFEST.sha256` (SHA-256 of every other file) and
  `tools/verify_manifest.py`, which reports MISSING / MODIFIED / EXTRA files in an extracted package.

## Stage A FINAL -- audit; test-injection seam removed (NOT run with Gno by the auditor)

### Changed
- `actions.gno`: removed the package-level `var tokenResolverFactory` and
  `defaultTokenResolverFactory`. Added `productionResolver(cur)`, `newEnv(cur, withBank, tokens)`;
  `mustEnv` now = `newEnv` + `productionResolver`. `CreateMarket`, `DepositCollateral`,
  `WithdrawCollateral`, `Liquidate` are one-line wrappers over unexported `*With` bodies
  that take the resolver explicitly. Guards, order of checks and engine calls are unchanged.
- `tokens.gno`, `storage.gno`: comments only.
- `actions_test.gno`: fake resolver passed explicitly (`actWorld.res`) to the `*With` bodies; no global swapped.
- `resolver_test.gno`: 2 factory tests replaced by 3 (production resolver fails closed; real `CreateMarket`
  fails closed; real `DepositCollateral` / `WithdrawCollateral` / `Liquidate` fail closed with no state change).
  Realm count 42 -> 43 (confirmed by the owner's Windows run).
- New `tools/stage_a_checks.py` (static no-mutable-resolver check; scripted mutation checks).
- `ARCHITECTURE.md`, `BUILD_STATUS.md`, `VERIFY_WINDOWS.md`, `SECURITY_NOTES.md`: updated; previous Stage A text kept as history.
- Pure package: unchanged (byte-identical).

### Verification
Owner's Windows run: pure 32 PASS, realm 43 PASS (42 tests + 1 filetest), `static: OK`.
The auditor had no Gno toolchain.

### Mutation 7 fix (second follow-up)
- `tools/stage_a_checks.py`, mutation 7 only (mutations 1-6 untouched): `if false {` made Gno abort at
  package load (nil pointer dereference, no test ran) when the owner ran it. It is a constant condition,
  the only way mutant 7 differed from the six that loaded; the loader cause itself was not independently
  confirmed. Replaced by the non-constant `if after < before || after-before > amount {`, which drops the
  under-delivery half of the deposit exact-delta check. Added a STRICT rule for this mutant: caught only
  if `TestDepositCollateral` started (`=== RUN`), failed via `--- FAIL:`, and the run contains no
  `runtime error` / `nil pointer` / `panic:` / `goroutine` text. No production or test code changed.

### Mutation script fix (follow-up)
- `tools/stage_a_checks.py`: the first mutant referenced test-only symbols from a production
  file, so `gno test` aborted at package load (nothing ran). Mutants are now self-contained
  (`mutPermissiveResolver` scaffold appended to the scratch copy), mutants referencing test
  symbols are refused, the unmutated baseline must be green, and a run where no test ran or that
  aborted without `--- FAIL:` is INVALID rather than caught. nil-fallback mutant now returns a
  permissive resolver (assertion failure) instead of a nil-pointer panic. Added a
  WithdrawCollateral-bypass mutant (7 total). No protocol/production code or test changed.

## [HISTORICAL] Stage A -- per-call token resolver plumbing (Gno v1.8.0)

### Changed (architecture only; behaviour unchanged, production resolver still fails closed)
- `storage.gno`: `Env.Tokens TokenResolver`.
- `tokens.gno`: removed package-level `var tokenResolver`; added `Env.resolver()` (nil `Tokens` -> fail closed).
- `engine.gno`: `createMarket` / `token()` resolve via the call's `Env`; `token(ms)` -> `token(env, ms)`.
- `actions.gno`: `tokenResolverFactory(cur)` builds the resolver per call in `mustEnv`; default is fail-closed.
- `cribb.gno`: `init()` no longer sets a resolver.

### Tests
- `cribb_test.gno`, `actions_test.gno`: resolver injection moved from the global to `Env` / the factory seam (assertions unchanged).
- New `resolver_test.gno`: 6 tests (missing resolver fails closed; per-Env not global; production factory and real
  `CreateMarket` entry point fail closed).

### Results on Gno v1.8.0
Pure package 32 PASS (byte-identical to the previous drop). Realm package 42 PASS (36 existing + 6 new).

### Not done
No GRC20 adapter, no Onyx imports, no dependency changes, no allowlist, nothing deployed. See BUILD_STATUS.md
"Stage A" for what is unverified and deferred to Stage B.

## Milestone 03 -- payment-path hardening (Gno v1.8.0)

### Security
- `actions.gno`: new `mustUserCall(cur)` (`cur.Previous().IsUserCall()`); `mustAttachedUgnot` now takes `cur`
  and runs the guard BEFORE `unsafe.OriginSend()` is read. Affects exactly `Supply`, `Repay`, `Liquidate`.
  Calls from code realms (intermediaries) and from the `maketx run` ephemeral realm are rejected with
  `cribb: payable functions must be called directly by a user (maketx call)`. `IsUser()` is not used.
- Behaviour change: other realms can no longer call the three payable functions. Non-payable
  functions are unchanged (still reject attached coins; still callable by realms).
- Header comment of `actions.gno` rewritten (it claimed the file was uncompiled/untested).

### Tests (nothing removed or edited; `cribb_test.gno` byte-identical to the previous drop)
- NEW `actions_test.gno` (9 tests): real entry points, real banker/OriginSend/ChainHeight, fake collateral token only.
  TestActionSupplyByUser, TestActionBorrowRepayAndRefundByUser, TestActionLiquidateByUser,
  TestActionShapesAreWhatWeThinkTheyAre, TestActionPayableRejectsNonUserCallers,
  TestActionPayableRejectsNonUserEvenIfCoinsArrived,
  TestActionNonPayableRejectsCoinsButAllowsRealmCallers, TestActionPayableAttachmentValidation,
  TestActionUncreditedUserEnvelopeFailsClosed.
- NEW `z_payable_intermediary_filetest.gno`: genuine code-realm intermediary rejected at Supply/Repay/Liquidate.
- Mutation-checked: guard removed, or weakened to `IsUser()` => the rejection tests fail.

### Docs
- BUILD_STATUS.md (Milestone 03 section incl. explicit limits), SECURITY_NOTES.md (Payment safety), README.md,
  VERIFY_WINDOWS.md (exact CMD commands).

### Results on Gno v1.8.0
- Pure package: 32 PASS. Realm package: 36 PASS (26 original + 9 new + 1 filetest).

### Not done / limits
- No real GRC20/Onyx adapter (still fails closed). No node-level `maketx run`/txtar integration test.
- Unit VM does not revert coins/state on a rejected call; tests assert guards fire before state changes.

## Milestone 02 fix (previous drop)
- `banker.OriginSend()` -> `unsafe.OriginSend()`; `avl.Tree.Get` two-value call sites -> `avlGet` helper.
  Root cause of the realm failing to type-check on Gno v1.8.0.
