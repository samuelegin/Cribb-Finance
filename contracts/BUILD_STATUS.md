# CURRENT STATUS — 10 DECEMBER 2026

> This update supersedes earlier status statements below wherever they conflict. Historical records and original verification evidence are intentionally preserved.

## Current implementation and deployment

- Cribb realm deployed on Gno.land Onyx (`onyx-1`).
- GRC20 collateral adapter implemented, deployed and verified against the Onyx registry.
- WUGNOT Market 1 and GNS Market 2 exist on-chain.
- GNS Market 2 created at height `1,756,147`; transaction `0kDdcXYMAVuyhHcORqVUAgttaFWd/HMhUJxK03UM+ho=`.
- GNS Market 2 currently has no oracle price (`oracle.hasPrice=false`).
- WUGNOT Market 1's latest recorded state was paused with a stale price.

## Current local verification

- Pure Gno tests: 32 PASS.
- Realm Gno tests: 65 PASS.
- Mutation checks: 16/16 caught.
- Two additional Phase 1 mutants: 2/2 caught.
- Native GnoSwap TWAP chain-reader tests: 11/11 PASS.
- Updater tests: 65/65 PASS.

## Oracle updater

The native Onyx GnoSwap TWAP reader is implemented and tested. Pool metadata has been verified. All updater assets remain disabled. No live automated price publication or continuous updater operation is established.

## Local source versus deployed code

The Phase 1 debt-free collateral withdrawal fix is implemented and tested locally but has **not** been deployed to Onyx. The deployed realm must not be assumed to contain this change.

## Safety

Cribb remains unaudited and testnet-only. Local test results do not establish production readiness or safety for real funds.

---
> **Update (documentation finalization, after this file's Stage B section was written).** The owner has reported an independent Windows run of the Stage B package: manifest 96/96 present and valid, pure Gno tests passed, realm Gno tests 60 passed, Stage B static checks passed, and all mutations shown in the supplied Windows output caught; frontend tests and Vite build were reported passing earlier. That raw Windows output is **not included in this package**, so those results are recorded here as *owner-reported*. Statements below such as "the owner's Windows run of Stage B is still required" were true when written and are kept as history. Still unverified: Onyx registry path/API, on-chain rollback of token moves, `vm/qeval` envelope on a live node, Adena. **Oracle improvements are deferred until testnet testing** (see `SECURITY_NOTES.md`). NOT deployed, NOT audited, NOT safe for real funds. Deployment preparation: `../DEPLOYMENT_ONYX.md`.


## STAGE B (this drop) -- read this first; it supersedes every Stage A statement below that says tokens fail closed / no getters / no CreateMarket wrapper

**Status: Stage B contract work is implemented and verified LOCALLY on Linux with the official Gno v1.8.0 release binary. NOT deployed. NOT audited. NOT verified on Onyx.**

### What the uploaded project contained when this session started
The upload was the M03 v2 package: the Stage A realm (byte-for-byte; manifest OK) plus the M03 frontend.
**No Stage B contract code existed**: no GRC20 adapter (`productionResolver` still returned the fail-closed resolver), no
getters, no primitive CreateMarket, no Stage B tests or documents. Stage B was therefore started at its first task, not continued.

### Verification environment (reproducible)
- `gno` = official `gno_linux_amd64` from the GitHub release v1.8.0; its SHA-256 `ca300ce1...408983` matches the release `CHECKSUMS.txt`. `gno version` prints `v1.8.0`.
- `GNOROOT` = the `v1.8.0` source tag (needed for stdlibs). No Docker. Linux, not Windows: **the owner's Windows run of Stage B is still required.**
- Stage A baseline reproduced first with the same binary: manifest OK, pure `ok`, realm 43 PASS / 0 FAIL.

### Stage B result
| Check | Result |
|---|---|
| `gno test -v ./p/.../cribb` (pure, unchanged) | `ok` |
| `gno test -v ./r/.../cribb` (realm) | `ok`, 60 `--- PASS` lines, 0 FAIL (Stage A had 43) |
| `python tools/stage_b_checks.py static` | `static: OK` |
| `python tools/stage_b_checks.py mutate` | baseline green, 16/16 mutants CAUGHT (each by its named test, run in isolation) |
| frontend `npm test` | 44 pass, 0 fail (24 before) |
| frontend `npx vite build` | succeeds |

### Task status
| # | Stage B objective | Status |
|---|---|---|
| 1 | Production GRC20 collateral adapter (`grc20_adapter.gno`) | **Done**, tested against a REAL `grc20` token in the REAL `grc20reg` (vendored from v1.8.0). Not verified against Onyx's deployed registry (see Unverified). |
| 2 | Structured getters (`views.gno`: `MarketCount`, `MarketJSON`, `PositionJSON`, `OracleJSON`, `Preview*Shares`, `RealmAddress`) | **Done**, JSON, every uint64 a quoted string. |
| 3 | CreateMarket MsgCall compatibility (`market_args.gno: CreateMarketSimple`) | **Done.** Blocker confirmed from VM source: `convertArgToGno` rejects struct arguments. |
| 4 | Secure oracle | **Partly. Reviewed + tested + monitoring view; NOT "made secure".** No verified on-chain price source exists to integrate; trust is still the reporter set. See SECURITY_NOTES "Stage B: oracle". |
| 5 | Frontend ABI compatibility | **Done** against the realm source and real VM output fixtures; not exercised with a live node or Adena. |
| 6 | Expanded tests and mutation checks | **Done** (above). |
| 7 | Docs and packaging | **Done** (this drop). |

### Exact blockers / unverified (none were guessed around)
1. **Onyx registry**: the adapter imports `gno.land/r/nt/grc20reg/v0` (exists in the v1.8.0 tree, vendored here for local tests). Whether Onyx deploys that exact path/API is unverified; if not, only `grc20_adapter.gno` changes.
2. **Transaction atomicity of token moves**: the adapter lets a failed token call panic and relies on the chain discarding the whole tx. The unit-test VM does NOT roll back another realm after a caught panic (observed: see `TestGRC20IssuerBurnBlocksOperations` comment), so rollback on a real node is unproven.
3. **`vm/qeval` output envelope and JSON string quoting** for the views are from Gno docs; frontend fixtures contain the real VALUE the realm returns, wrapped by us. Unverified on a live node.
4. **Liquidation preview**: no view computes seized collateral, so `minCollateralOut` is 0 (user acknowledgement in the UI).
5. **Token-realm convention**: the app approves/reads balances with the token realm's own `Approve(spender, amount)` / `BalanceOf(owner)` (foo20 shape). Not every GRC20 realm names these that way.
6. **Mutation/rollback/owner run**: not run on Windows by the owner; Stage A's owner-run results are history.



**Status of the Stage A FINAL drop: owner-run on Windows -- pure 32 PASS, realm 43 PASS, static check OK (see "Stage A FINAL audit" below). Mutation checks: script defect found and fixed, corrected mutants not yet executed against Gno. The auditor itself had no Gno toolchain. The statement that follows ("compiled and executed on Gno v1.8.0") describes the PREVIOUS drop and is historical. NOT audited by a third party, NOT approved for deployment.**

~~Previous banner (historical):~~ compiled and executed on Gno v1.8.0; payable entry points hardened and tested at action level (see Milestone 03 section).

The older sections further down were written before any toolchain was available and are kept for history; where they say "not run" or "unverified", the section below supersedes them for the items it lists.

## Stage A FINAL audit (this drop) -- resolver seam removed

**Read this section first; it supersedes the "Seam used by tests" decision and the
test counts in the previous Stage A section below (kept for history).**

**Verification status of THIS drop.**
- **Run by the project owner on Windows (Gno built from source; `gno version`
  printed `develop`; the exact commit was not recorded in the pasted output):**
  pure package `ok`, 32 `--- PASS`; realm package `ok`, 43 PASS lines (42 test
  functions + the `z_payable_intermediary_filetest.gno` filetest);
  `python tools\stage_a_checks.py static` -> `static: OK`. These are the owner's
  results; the auditing session could not run Gno itself.
- **Mutation checks: first attempt FAILED on the first mutant and was a defect in
  the mutation script, not in the protocol code.** That mutant made
  `productionResolver` return test-only symbols (`actResolver`, `newFakeToken`).
  `gno test` loads the realm package without `_test.gno` files, so the VM aborted at
  package load (`nil pointer dereference ... cribb:0`), no test ran, and there was
  no `--- FAIL:` line. Fixed: every mutant is now self-contained (a permissive
  resolver defined inside the mutation text), the script refuses mutants that
  reference test symbols, checks the unmutated baseline is green first, and reports
  a mutant where no test ran or the run aborted without `--- FAIL:` as INVALID, not
  caught. The corrected mutants (7 now, incl. WithdrawCollateral) have only been
  anchor- and syntax-checked by the auditor; they are **not yet executed against
  Gno**. Re-run `python tools\stage_a_checks.py mutate`.
- **Mutation status after the owner's second run:** baseline green (43 PASS) and mutations
  1-6 CAUGHT by the intended tests. Mutation 7 (deposit exact-delta canary) was INVALID: its
  `if false {` replacement made Gno abort at load. Mutation 7 was rewritten (non-constant weakening,
  strict catch rule); the rewritten version has NOT yet been executed against Gno.
- **Package completeness:** `python tools\verify_manifest.py` checks an extracted package against `MANIFEST.sha256`.
- **Source-level checks run by the auditor:** every `.gno` file (and every mutant)
  parses with Go's parser (syntax only); `static`; `mutate --dry-run`; the pure
  package is byte-identical to the uploaded ZIP (SHA-256).
- **The earlier session's "32 / 42 PASS on Gno v1.8.0" numbers are historical**
  (previous drop, still had `tokenResolverFactory`).

**What changed vs the uploaded Stage A ZIP.**
- `actions.gno`: the package-level `var tokenResolverFactory` and
  `defaultTokenResolverFactory` are GONE. Replaced by the plain function
  `productionResolver(cur realm) TokenResolver` (returns the fail-closed
  `unverifiedTokenResolver{}`), `newEnv(cur, withBank, tokens)` and
  `mustEnv(cur, withBank)` (= `newEnv` with `productionResolver(cur)`).
- The four entry points that can reach a token (`CreateMarket`, `DepositCollateral`,
  `WithdrawCollateral`, `Liquidate`) are now one-line wrappers that pass
  `productionResolver(cur)` to unexported bodies `createMarketWith`,
  `depositCollateralWith`, `withdrawCollateralWith`, `liquidateWith`. The bodies hold
  ALL the guards (`mustNoAttached` / `mustAttachedUgnot` incl. `IsUserCall`), Env
  construction and the engine call, unchanged in order and content. All other entry
  points still use `mustEnv` and therefore the production resolver.
- `engine.gno`, `oracle.gno`, `render.gno`, `cribb.gno`, the pure package: NOT changed.
  `tokens.gno` / `storage.gno`: comments only.
- Tests: `actions_test.gno` passes the fake resolver explicitly (`a.res`) to the
  `*With` bodies; no global is saved/restored for it. `resolver_test.gno`: the two
  factory tests were replaced by three (below). No assertion was removed or weakened.

**Why this design.** A realm value cannot live in package state, so the resolver must
be per call. A test seam that is a mutable package variable is avoidable: the
exported entry points are thin and the logic worth testing is in the `*With` bodies,
which take the resolver as a parameter. Production code now contains no way to
install a resolver other than editing source; no permissive resolver exists in any
production file (the fake lives only in `_test.gno`).

**Trade-off (be aware).** The exported entry points `CreateMarket`,
`DepositCollateral`, `WithdrawCollateral`, `Liquidate` are never executed with a fake
resolver: their happy paths run through the `*With` bodies. What stands between the
two is the one-line wrapper `...With(cur, productionResolver(cur), ...)`. That
wrapper is covered by tests that run the REAL exported entry points and require the
fail-closed error, and by mutation checks that swap the resolver in each wrapper.
Wrapper argument ORDER (e.g. marketID/amount swapped) is not covered by a fake-token
test; it is caught only by compilation/types for mismatched types, so keep the
wrappers one line and review them by eye. A Stage B integration test against real
tokens will exercise the exported path end to end.

**Test count (confirmed by the owner's Windows run).** Realm: the previous 42 minus 2 replaced
(`TestDefaultResolverFactoryFailsClosed`,
`TestActionCreateMarketFailsClosedWithProductionFactory`) plus 3 new =
**43** (`TestProductionResolverFailsClosed`,
`TestActionCreateMarketFailsClosedWithProductionResolver`,
`TestActionTokenEntryPointsFailClosedWithProductionResolver`). The new third test
additionally covers real `DepositCollateral`, `WithdrawCollateral`, `Liquidate`
failing closed, which previously had no entry-point-level fail-closed test.
Pure: expected **32**, unchanged.

**Mutation checks (scripted, NOT yet executed against Gno).** `python tools/stage_a_checks.py mutate`
runs the unmutated baseline, then 7 self-contained mutants on scratch copies and
requires the named tests to fail by assertion: permissive `productionResolver`;
nil-`Env.Tokens` falling back to a permissive resolver; each of
CreateMarket/DepositCollateral/WithdrawCollateral/Liquidate bypassing the production
resolver; removal of the deposit exact-delta check. See the status note above.

**Still not proven / not done (unchanged).** Real GRC20/registry adapter (Stage B),
real token compatibility, on-chain transaction rollback, Onyx deployment. The `eng`
package variable (the persistent engine pointer, not a resolver) is unchanged and is
swapped by tests.

## [HISTORICAL - superseded by the section above where they differ] Stage A -- per-call token resolver plumbing (Gno v1.8.0)

**Scope.** Architecture preparation ONLY. No real GRC20/registry import, no
adapter, no real `TransferFrom`/`Transfer`/`BalanceOf`, no allowlist, no change
to market-creation policy, no change to the pure package. The production
resolver still fails closed. **Cribb is NOT ready for Onyx deployment.**

**What changed.**
- `storage.gno`: `Env` gained `Tokens TokenResolver` (per-call).
- `tokens.gno`: the package-level `var tokenResolver` is GONE. New
  `Env.resolver()` returns `Env.Tokens`, or the fail-closed
  `unverifiedTokenResolver` when `Env.Tokens == nil`.
- `engine.gno`: `createMarket` and `token()` resolve through the call's `Env`
  (`env.resolver().Resolve(..)`); `token(ms)` became `token(env, ms)` (3 callers:
  deposit, withdraw, liquidate). No validation, delta, solvency, rollback or
  reentrancy logic was touched.
- `actions.gno`: `mustEnv` sets `Env.Tokens = tokenResolverFactory(cur)`.
  `tokenResolverFactory` defaults to `defaultTokenResolverFactory`, which returns
  `unverifiedTokenResolver{}`.
- `cribb.gno`: `init()` no longer assigns a resolver.

**How the live realm capability reaches a future adapter.** Each entry point
already receives `cur realm`; `mustEnv(cur, ..)` hands it to
`tokenResolverFactory(cur)`, which builds a NEW resolver for that call. In Stage B
that constructor returns an adapter value that captures `cur` and lives only for
the call; the engine reaches it solely through `Env.Tokens`. Nothing realm-bound is
stored in package or engine state. Stage B adapter construction must be cheap and
side-effect free, because `mustEnv` runs it on every entry point, including ones
that never touch a token.

**Verified in this stage (executed, Gno v1.8.0).** A scratch realm outside the
project (not shipped) showed:
- a `realm` value CAN be carried in a per-call struct (`Env`) and in an adapter
  value built from it; `IsCurrent()` is true and `PkgPath()` is the realm itself;
- a `realm` value CANNOT be stored in package state: the VM aborts with
  `cannot persist realm value: realm values are ephemeral and tied to a call frame`.
  So a package-global resolver holding `cur` is not merely discouraged, it is rejected.

**Seam used by tests (decision to review).** Action-level tests drive the REAL entry
points, so they need to inject a fake resolver. `tokenResolverFactory` is a
package-level function variable for that purpose. It holds no realm value and no
resolver instance, nothing assigns it in production, and only this realm's own code
could. It is still mutable package state; if you want it gone, the alternative is to
drop the injection and move the action-level token flows to a Stage B harness.

**Onyx API/dependency verification (source read, see "Unverified" for gaps).**
Read from the Onyx testnet pages (`onyx.testnets.gno.land`, chain `onyx-1`):
- `r/nt/grc20reg/v0/grc20reg.gno` in full: `Get(key string) *grc20.Token` (L60),
  `Transfer(_ int, rlm realm, tokenKey string, to address, amount int64)` (L119),
  `TransferFrom(_ int, rlm realm, tokenKey string, from, to address, amount int64)`
  (L137), `Register(cur realm, token *grc20.Token, slug string) string` (L32).
  Failures panic (no error return). Key format is `rlmPath.symbol` (L40, L43).
- `p/nt/grc20/v0/token.gno` and `tellers.gno` in full: `GetDecimals() int` (L128),
  `BalanceOf(address) int64` (L149), `Allowance(owner, spender) int64` (L154),
  `RealmTeller(_ int, rlm realm) Teller`; amounts are `int64`; the spender is the
  realm whose live `cur` is passed (tellers.gno L191-203); `Mint`/`Burn` are
  `PrivateLedger` methods held by the token's own realm.
- `r/gnoswap/common` (Onyx) is an upgradeable proxy exposing no decimals getter;
  excluded from the Cribb design.
- Cross-check against the v1.8.0 tag (`examples/gno.land`): `grc20reg.gno` 204
  lines, `token.gno` 391, `tellers.gno` 216 and the function line anchors above
  match what the Onyx pages showed. This is a line-count/anchor comparison, NOT a
  byte comparison.
- Import closure at v1.8.0 (non-test files): `grc20/v0` -> `avl/v0`, `seqid/v0`,
  `ufmt/v0`; `seqid/v0` -> `p/nt/cford32/v0`; `grc20reg/v0` -> `p/moul/md/v0`
  (-> `p/nt/markdown/sanitize/v0`), `p/nt/avl/rotree/v0`, `avl/v0`, `fqname/v0`,
  `grc20/v0`, `ufmt/v0`.

**Unverified / open (do not rely on these).**
- Byte equality of Onyx's deployed sources with the v1.8.0 examples; Onyx's
  `seqid`, `fqname`, `md`, `rotree`, `cford32` and `sanitize` pages were not read.
- `r/gnoswap/common/v1` implementation, `upgrade.gno` access control: not read.
- The sandbox could not reach any Gno RPC, so nothing was downloaded from Onyx.
- `gno test` resolves packages missing from the workspace by downloading them from
  `rpc.gno.land` (MAINNET) by default; a Stage B build must point it at Onyx
  explicitly or vendor audited copies, otherwise tests may silently run against
  mainnet sources.
- Local dependency layout differs from upstream: the workspace has
  `p/nt/avl/v0/rotree` and `p/nt/avl/v0/pager` NESTED inside `avl/v0`, while
  `grc20reg/v0` imports `gno.land/p/nt/avl/rotree/v0` (a separate package path).
  Local `avl/v0` files and `ufmt/v0` are identical to the v1.8.0 examples; `grc20/v0`,
  `grc20reg/v0`, `seqid/v0`, `fqname/v0`, `md/v0`, `cford32/v0` and
  `markdown/sanitize/v0` are not present locally.
- `fqname`'s exact separator was taken from comments/examples, not its source.
- Stage B behaviour of a panicking registry call inside the engine's
  snapshot/restore logic is untested (see below).

**Deferred to Stage B (not started).**
`grc20_adapter.gno`; real `grc20reg`/`grc20` imports and dependency setup
(Onyx RPC override or audited vendoring); `uint64`<->`int64` conversion with
rejection above `MaxInt64`; rejecting negative balances; decimals read from the
registered token (0..18); Cribb's realm as `TransferFrom` spender; registry-key
validation; whether to allowlist tokens (product decision); optional `Token.ID()`
pinning; integration tests against a real `grc20` token and registry; panic
atomicity tests; on-chain (Onyx) smoke test.

**Tests and results (Linux sandbox, official `gno` v1.8.0 release binary, SHA-256
checked against the release `CHECKSUMS.txt`; `GNOROOT` = a clone of tag `v1.8.0`,
commit `fc79041f4cd1a7b3ed4b316dc5ac14162eb78730`).**
```
gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb   -> ok, 32 PASS
gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb   -> ok, 42 PASS
```
Realm 42 = the original 36 (all still pass; none removed or renamed) + 6 new in
`resolver_test.gno`: missing resolver fails closed on `createMarket`; missing
resolver fails closed on deposit/withdraw/liquidate with no token or audit change;
resolver is per-Env not global (two worlds); resolver consulted per call; production
factory is fail-closed and stateless; REAL `CreateMarket` entry point with the
production factory aborts with `ErrTokenRegistryUnverified`.

**Existing tests were edited (resolver injection only).** Earlier statements in
this file that `cribb_test.gno` is byte-identical refer to Milestone 03. In Stage A:
`cribb_test.gno` -- `world.env()` sets `Tokens: w`, the global assignment in
`newWorld()` was removed, `TestUnverifiedRegistryFailsClosed` passes the
unverified resolver via `Env`; `actions_test.gno` -- injects/restores
`tokenResolverFactory` instead of the old global. Assertions are unchanged.

**Mutation checks (scratch copies, not shipped).** Removing the nil-`Env.Tokens`
fallback fails `TestMissingResolverFailsClosedOnCreateMarket` and
`TestMissingResolverFailsClosedOnTokenOperations`; making the default factory return
a permissive resolver fails `TestDefaultResolverFactoryFailsClosed`.

**Not proven.** These are unit tests with fakes. They do not prove real token
compatibility, allowance semantics, or on-chain rollback.

## Milestone 03 -- payment-path hardening and action-level tests (Gno v1.8.0)

**Change.** Payable entry points (`Supply`, `Repay`, `Liquidate`) now call
`mustUserCall(cur)` -- `cur.Previous().IsUserCall()` -- BEFORE `unsafe.OriginSend()`
is read. `IsUser()` is deliberately not used (it also accepts the ephemeral
`maketx run` realm). Non-payable entry points are unchanged: they only reject
attached coins and remain callable by realms.

**Tests added (no existing test touched; `cribb_test.gno` byte-identical).**
`actions_test.gno` -- 9 tests through the REAL entry points with the REAL
chain banker, `unsafe.OriginSend()`, `runtime.ChainHeight()` and crossing
semantics: user Supply; user Borrow/Repay incl. overpayment refund paid by the
banker; user Liquidate incl. refund; rejection of an intermediary code realm and
of a `maketx run`-shaped realm at Supply/Repay/Liquidate (state, balances and
backing unchanged); rejection even when the coins did arrive; non-payable
functions reject attached coins but accept realm callers; attachment validation
(none / two coins / wrong denom); an un-credited envelope from a user call fails
closed on the native-backing check. Plus a fixture-sanity test and
`z_payable_intermediary_filetest.gno`: a real code realm making a genuine
cross-realm call (no `SetRealm` injection) is rejected at all three entry points.

**Mutation checks (scratch copies, not shipped).** Removing the guard, or
weakening it to `IsUser()`, makes `TestActionPayableRejectsNonUserCallers` and
`TestActionPayableRejectsNonUserEvenIfCoinsArrived` fail.

**Results (Gno v1.8.0).** Pure package: 32 PASS. Realm package: 36 PASS = 26
original + 9 new + 1 filetest.

**What the new tests do NOT prove (runtime/harness limits).**
- The collateral token is still a fake (`fakeToken` installed as the
  `TokenResolver`): the production resolver fails closed because no GRC20/Onyx
  adapter has been verified. Nothing here tests a real token.
- The unit-test VM cannot move coins from a user to the realm. A user payment is
  simulated by `testing.IssueCoins(realmAddr)` + `testing.SetOriginSend(...)`.
- Caller shapes are injected with `testing.SetRealm`. A `maketx run`-shaped
  realm is built with `runtime.NewRealm(addr, "gno.land/e/<addr>/run")`; no real
  `maketx run` transaction, mempool or node was exercised. The filetest covers a
  genuine code-realm intermediary only.
- Atomic revert of coins on panic is a chain/VM property; the unit VM does not
  revert state or coins on a rejected call. Tests therefore assert that guards
  fire BEFORE any state change, not that the VM reverts.
- No gas measurement, no concurrency/multi-tx behaviour, no node-level
  integration (`.txtar`) test.

## Verification update (Gno toolchain run)
Toolchain: `gno` built from the official `gnolang/gno` tag `v1.8.0` (Go 1.25.9).

**Root cause of the realm test failure.** The realm used two APIs that do not
exist in Gno v1.8.0, so the package could not be type-checked/loaded:
1. `banker.OriginSend()` -- removed from `chain/banker`; v1.8.0 provides
   `chain/runtime/unsafe.OriginSend()` (and `banker.BankerTypeOriginSend`).
2. Two-value `avl.Tree.Get` (`v, ok := tree.Get(k)`) -- in v1.8.0 `Get`
   returns a single value (`nil` if absent); presence is `Has`.
Both were listed above as "unverified APIs supplied from a local inspection".
On the untouched ZIP, `gno test` reports 7 `gnoTypeCheckError`s (2x
`undefined: banker.OriginSend`, 5x `assignment mismatch ... Get returns 1 value`).
The reported `nil pointer dereference (code=gnoUnknownError)` was NOT reproduced
with the official v1.8.0 toolchain; the reporter's toolchain may differ.

**Fix.** `actions.gno`: `banker.OriginSend()` -> `unsafe.OriginSend()` (2 sites).
`storage.gno`: added `avlGet(tree, key) (any, bool)` (uses `Has` + `Get`);
`engine.gno`, `oracle.gno`, `storage.gno`: 5 call sites use it.
No test file, accounting, access-control or fail-closed logic was changed.

**Results (Gno v1.8.0).**
- `gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` -> 32 PASS, ok
- `gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` -> 26 PASS, ok
- `gno test ./...` also reports FAIL for vendored `p/nt/avl/v0/pager/v0` (and
  remote-dependency setup of seqid/uassert/urequire). Identical on the
  untouched original; unrelated to Cribb.

**Remaining limitations at that point** (superseded by the Milestone 03 section above them where noted): `actions.gno` had no test executing it and payable entry points had no `IsUserCall()` guard -- both addressed in Milestone 03. Still true: token registry adapter unverified/fail-closed, no Onyx/GRC20 compatibility claimed, the closure-removal test patch was kept but not shown necessary on v1.8.0.

## What was actually run
| Item | Result |
|---|---|
| Gno / Go toolchain | **Not available** (no `go`, no `gno`, no network) |
| `gno test` on Milestone 02 | **Not run. No GnoVM results exist.** |
| Milestone 01 | Not re-run. You reported 32/32 passing locally. Inspected your uploaded ZIP: `types.gno`, `math.gno`, `math_test.gno` are byte-identical (`cmp`) to the Milestone 01 source delivered earlier; only extension + manifest differ. Shipped here unchanged. |
| Static checks I could run | no `.go`/`gno.mod` files; every file starts with `package cribb`; brace/paren balance per file; no `std.`/`unsafe` use; imports listed below |
| Follow-up compatibility patch | Removed anonymous function literals and function-valued hooks from `cribb_test.gno`; replaced resolver function variable with `TokenResolver` interface; corrected malformed literal `` `r`n `` text in `actions.gno`. Static inspection only; GnoVM execution still required. |
| Python | Used only to compute expected numbers for tests (`tools/m2_expected_values*.py/.txt`) mirroring Milestone 01 formulas; not a Gno execution |

## Discrepancies in the uploaded Milestone 01 ZIP
- 12 stray zero-byte files in `p/.../cribb/`: `1)`, `32`, `32)`, `64`, `a`, `d`,
  `type`, `BaseRateBps`, `ErrDivisionByZero`, `uint(i))`, `uint(i-64))`,
  `uint(i-128))` — they look like accidental shell redirections of text
  containing `>`. **Excluded** from this archive.
- The ZIP used backslash path separators (Windows packaging); Linux `unzip`
  warns but extracts.
- `gnomod.toml` there: `module = "gno.land/p/…/cribb"` and `gno = "0.9"` — kept.
  No `gnowork.toml` was present; one is added (comment-only; its required
  contents are unverified).

## Implemented (unverified)
CreateMarket, SubmitPrice, Supply, Withdraw, DepositCollateral,
WithdrawCollateral, Borrow, Repay, Liquidate, AddReporter, RemoveReporter,
PauseMarket, UnpauseMarket, RecoverOracle, ProposeAdmin, AcceptAdmin, Render.

## Tests written (cribb_test.gno, 26 tests, not run)
CreateMarket, UnverifiedRegistryFailsClosed, AdminControls, MedianRule,
OracleQuorumDuplicatesAndMedian, OracleStalenessFutureAndRotation,
OracleCircuitBreakerAndRecovery, SupplyAndWithdraw, WithdrawLimitedByLiquidity,
InterestAccrualRepayAndLenderExit, PartialRepay, DepositCollateral,
WithdrawCollateral, Borrow, PausedMarketBehaviour, LiquidationPartial,
LiquidationDustRule, BadDebtWithoutReserves, BadDebtAbsorbedByReserves,
BadDebtReservesInsufficient, CrossMarketIsolationAndGlobalSolvency,
RawBalanceDonationDoesNotMoveSharePrice, FailedNativeTransfersLeaveNoPartialState,
FailedTokenTransfersLeaveNoPartialState, ReentrancyIsRejected,
InvariantCheckDetectsTampering. (`checkAll` re-verifies accounting identities,
position sums and backing in most of them.)
[Historical -- Milestone 02 text] The 26 engine tests use fakes and do not touch actions.gno; `actions_test.gno` (Milestone 03) now does, with a fake collateral token only.
External Onyx integration tests: **not written** (need a verified adapter and a
deployed realm).

## Unverified APIs (supplied by you from a local v1.8.0 inspection; not checked by me)
`chain.Coin/Coins`, `banker.OriginSend`, `banker.NewBanker(banker.BankerTypeRealmSend, cur)`,
`GetCoin(address,string) int64`, `SendCoins(from,to,chain.Coins)` as method
values, `runtime.ChainHeight() int64`, `cur realm` crossing syntax,
`cur.IsCurrent()`, `cur.Previous().Address()`, `cur.Address()`; AVL import path
`gno.land/p/nt/avl/v0` and its API; `address` conversions and `delete`/closures
inside tests; panic-reverts-coins behaviour. `ufmt`/`chain.Emit`/GRC20 were
deliberately **not** used.

## Test-preprocessor compatibility patch
The WIP test file contained several anonymous function literals: resolver closures,
AVL iteration callbacks, and a closure stored in `fakeToken.hook`. These were
removed from the test file. `checkAll` now traverses AVL entries by index, the
fake resolver is an explicit `TokenResolver` implementation, and reentrancy is
simulated by explicit `reentryMode` state plus a named `world.runReentryProbe`
method. All 26 named `Test*` functions remain present. This is a compatibility
hypothesis based on the reported AST/preprocessor panic, not a confirmed root
cause until the user's GnoVM runs the patched suite.

The uploaded WIP also contained the literal characters `` `r`n `` embedded in
the `chainBank` declaration in `actions.gno`; these have been replaced with
ordinary source newlines. This correction should be checked by the local GnoVM.

## Remaining compile/test risks
1. Actual Gno v1.8.0 parser/preprocessor compatibility still needs local execution.
2. Chain/banker/runtime signatures and crossing-function behaviour remain unverified by tests.
3. `gnowork.toml` resolution and AVL import/runtime compatibility need local confirmation.
4. GRC20 registry adapter remains deliberately unimplemented and fail-closed.

## Remaining work
Verified GRC20/registry adapter; Onyx integration tests; devnet verification of
rollback and banker semantics; gas measurement; audit.


## Follow-up callback patch (Dec 2, 2026)
The current uploaded workspace still had anonymous callbacks in `oracle.gno`
(`freshPrices`) and `render.gno` (`Render`). Both have now been replaced with
indexed AVL traversal (`Size` + `GetByIndex`) to remove those remaining callback
sites. This is a targeted compatibility hypothesis, **not a confirmed fix**:
the local GnoVM must run the isolated realm test again. No test cases or
Milestone 01 math files were changed.
