# Cribb Finance -- Stage A final audit

> **HISTORICAL — Stage A assessment.** This document records the state and findings of the Stage A drop at the time of that audit. It has **not** been rewritten: its statements that the GRC20 adapter is missing, that tokens fail closed, that no getters exist, and that Cribb is "not ready for deployment" describe Stage A, not the current Stage B code. For the current implementation and risks see `STAGE_B_REPORT.md` (project root), `BUILD_STATUS.md` (Stage B section), `SECURITY_NOTES.md` and `../DEPLOYMENT_ONYX.md`. The overall verdict that Cribb is not audited, not production ready and not safe for real funds still holds.


Scope: independent source audit of the uploaded `cribb-finance-stage-a.zip`, removal
of the `tokenResolverFactory` test seam, documentation. Stage B is NOT started.
Cribb is NOT ready for deployment.

## 0. Verification status (read first)

| Item | Status |
|---|---|
| Gno toolchain in the auditing environment | **None.** Go 1.24.7 present; `gno` not installed; the Go module proxy is denied by the environment's network policy, so it could not be built. The project targets Gno v1.8.0 (per its own docs, `gnomod.toml` says `gno = "0.9"`). |
| `gno test` pure package | Not run by the auditor. **Owner ran it on Windows: 32 PASS, `ok`.** |
| `gno test` realm package | Not run by the auditor. **Owner ran it on Windows: 43 PASS (42 tests + 1 filetest), `ok`.** |
| Source parses (Go parser, syntax only) for all 11 realm `.gno` files | Run, OK. This is NOT Gno type checking. |
| `tools/stage_a_checks.py static` | Run, OK. Also run against a scratch copy with a factory var reintroduced: correctly FAILED. |
| `tools/stage_a_checks.py mutate --dry-run` | Run, OK (7/7 anchors match once, each mutant parses). |
| `tools/stage_a_checks.py mutate` (live, Gno) | Not run by the auditor. **Owner's Windows run: baseline green (43 PASS); mutants 1-6 CAUGHT by the intended tests. Mutant 7 was INVALID (`if false {` made Gno abort at load, no test ran); rewritten with a non-constant weakening and a strict catch rule. The rewritten mutant 7 has NOT yet been executed against Gno.** |
| Pure package byte-identical to uploaded ZIP | Verified by SHA-256 (hashes below), including from a fresh extraction of the final ZIP. |
| Previous session's "32 / 42 PASS on Gno v1.8.0" | Not reproducible here; kept in the docs only as historical. |

The realm compiles and its tests pass per the owner's run. Mutation results are still outstanding (re-run section 5).

## 1. Independent audit findings

Checked against the uploaded source (not against earlier reports):

1. **`Env` carries the resolver per call.** `Env.Tokens` (storage.gno); engine resolves
   only via `env.resolver()` (engine.gno: `createMarket`, `token()`); `token()` is
   called only from deposit, withdraw, liquidate. Confirmed by grep: no other
   `.Resolve(` call exists.
2. **Live realm capability not in package state.** No `realm` value is stored anywhere;
   the only package-level vars are `initialAdmin` (an address) and `eng` (`*Engine`).
   `Engine` fields contain no resolver/realm.
3. **Missing/unavailable resolver fails closed.** `Env.resolver()` returns
   `unverifiedTokenResolver{}` when `Tokens == nil`; that resolver always returns
   `ErrTokenRegistryUnverified`. Covered by existing tests (source-checked, not run).
4. **Production entry points cannot use a permissive resolver.** No permissive
   resolver type exists in any production file (the fake `actResolver`/`fakeToken` live
   only in `_test.gno`; `static` check enforces this).
5. **Fakes available to tests without weakening production.** See section 2.
6. **Resolver not replaceable through an unintended entry point.** Exported API
   takes no resolver argument. Before this audit it was replaceable by any code in
   the realm package (not by other realms) via `tokenResolverFactory`; that is now gone.

### Issues found

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | Medium (design) | `var tokenResolverFactory` was a mutable package-level function variable in **production** `actions.gno`, read by `mustEnv` on every call, assigned only by tests. No external realm could assign it, but any in-package edit or future code could silently swap in a permissive resolver for all entry points, and the production binary carried a test-only seam. | **Fixed** (section 2). |
| F2 | Info | Test-count and "passed on v1.8.0" claims in BUILD_STATUS/CHANGELOG describe a prior drop and could not be reproduced. | Docs now label them historical and say this drop is unrun. |
| F3 | Info / liveness | `withdrawCollateral` calls `oraclePrice` before anything else, so even a borrower with **no debt** cannot withdraw collateral while the oracle is stale, tripped, or below quorum. Fail-safe for solvency but a liveness trade-off. | Not changed (design decision, outside Stage A scope). Flagged for the owner. |
| F4 | Info | `depositCollateral` has no explicit `restore` after a post-`TransferFrom` failure (`ErrTokenDeltaMismatch`, `ErrCollateralInsolvent`); like the outgoing paths it relies on the entry point panicking and the VM reverting the token movement. This is the already-documented unverified rollback assumption. | Not changed. Still unproven; needs a real-token on-chain test. |
| F5 | Info | `eng` (engine pointer) is a package variable swapped by tests. It is state, not a resolver. | Unchanged. |
| F6 | Info | Trade-off introduced by F1's fix: the four exported token entry points are never run with a fake; see 2.3. | Documented; mitigated by tests and mutations. |

No security regression was found in the code paths reviewed (engine token paths,
oracle, supply/withdraw/borrow/repay/liquidate accounting, payable guards). This is a
review, not a proof.

## 2. Final resolver architecture

```
exported entry point (cur realm)            e.g. CreateMarket
   |  one line: passes productionResolver(cur)
   v
unexported body  createMarketWith(cur, tokens, ...)
   |  mustNoAttached / mustAttachedUgnot(IsUserCall) -- real guards
   |  newEnv(cur, withBank, tokens)       -> Env{Caller,Self,Height,Bank,Tokens}
   v
engine method(env, ...)  --> env.resolver()  (nil Tokens => fail closed)
```

* `productionResolver(cur realm) TokenResolver` is a plain function returning the
  fail-closed `unverifiedTokenResolver{}`. Stage B changes only its body (and may use
  `cur` to build a per-call adapter).
* `mustEnv(cur, withBank)` = `newEnv(cur, withBank, productionResolver(cur))` for every
  entry point that never touches a token (Supply, Withdraw, Borrow, Repay,
  SubmitPrice, admin). They can only fail closed.
* Only `CreateMarket`, `DepositCollateral`, `WithdrawCollateral`, `Liquidate` have a
  `*With` body (`createMarketWith`, `depositCollateralWith`, `withdrawCollateralWith`,
  `liquidateWith`). Order of guards and engine calls is identical to the previous code.
* Tests pass a fake resolver explicitly (`actWorld.res`) to the `*With` bodies, or set
  `Env.Tokens` on an Env they build. Nothing global is swapped for the resolver.

### 2.3 Trade-off
The exported `CreateMarket/DepositCollateral/WithdrawCollateral/Liquidate` run only
`...With(cur, productionResolver(cur), ...)`; their success paths are exercised through
the `*With` bodies. Covered instead: real exported entry points are run with the
production resolver and must fail closed (3 new/replaced tests), and mutation
checks swap the resolver in each wrapper. NOT covered by a fake-token test: argument
order inside those four one-line wrappers. Keep them one line and review by eye;
Stage B's real-token integration test should exercise the exported path end to end.
Alternatives rejected: keeping the factory var (mutable production global); moving
all token flows to Stage B (loses current action-level coverage of guards + banker +
OriginSend with token flows).

## 3. Security preservation

Not touched: `engine.gno`, `oracle.gno`, `render.gno`, `cribb.gno`, `cribb_test.gno`,
the pure package. Therefore unchanged: fail-closed market creation, token
identity/decimals validation, exact collateral-delta checks, native/solvency checks,
reentrancy lock, oracle quorum/freshness/jump checks, pause behaviour, admin
restrictions, snapshot restore. In `actions.gno` the payable guard
(`mustAttachedUgnot` -> `mustUserCall` before `OriginSend`) and `mustNoAttached` are
called in the same order as before. Test diffs: every removed line is a signature or
plumbing line; no assertion removed or weakened; `actions_test` assertion calls
45 -> 45, `resolver_test` 23 -> 31. No real adapter, no registry import, no
allowlist, no deployment.

## 4. Files

Modified: `r/.../cribb/actions.gno`, `actions_test.gno`, `resolver_test.gno`,
`tokens.gno` (comment), `storage.gno` (comment), `ARCHITECTURE.md`, `BUILD_STATUS.md`,
`CHANGELOG.md`, `SECURITY_NOTES.md`, `VERIFY_WINDOWS.md`.
Added: `tools/stage_a_checks.py`, `tools/verify_manifest.py`, `MANIFEST.sha256`, `STAGE_A_FINAL_AUDIT.md`.
Unchanged: everything else, including all of `p/`.

Counts (confirmed by the owner's Windows run, not by the auditor): pure **32**; realm **43** = previous 42 - 2 replaced
(`TestDefaultResolverFactoryFailsClosed`,
`TestActionCreateMarketFailsClosedWithProductionFactory`) + 3 new
(`TestProductionResolverFailsClosed`,
`TestActionCreateMarketFailsClosedWithProductionResolver`,
`TestActionTokenEntryPointsFailClosedWithProductionResolver`).
The count differs from the requested 42 for that reason; the new third test adds
fail-closed entry-point coverage for Deposit/Withdraw/Liquidate that did not exist.

### Pure package hashes (SHA-256)
```
2042b9aec7ce71d1d0bae22fa477dc295f759a1ddca8d8a5adc2970552968ee7  gnomod.toml
7c8398bf91a2249a95bea5d87b9c10474af279ab11d5c61097b96059ec66dcc4  math.gno
5cc92c725b26587291c796eacb7b2c14027261d97153ad79b9851dbf0e5e4439  math_test.gno
9ae839ffe9489ee0234e7b99999e3c77cbc35d200e6ca1ffa246c8ea2c5d96e5  types.gno
```

## 5. Commands for you to run (Windows CMD; full toolchain setup in VERIFY_WINDOWS.md)

```
gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb 2>&1 | find /c "--- PASS"
gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb 2>&1 | find /c "--- PASS"
python tools\verify_manifest.py
python tools\stage_a_checks.py static
python tools\stage_a_checks.py mutate
```
Expected: `ok` for both packages, `32` and `43`, `static: OK`, a `baseline` line, seven `caught` lines, then `mutate: OK`.

**(Resolved by the owner's run; kept for history.) Where a first Gno compile was most likely to complain:**
(a) the exported wrappers call the unexported crossing bodies as `fooWith(cur, ...)`
(non-crossing call, same shape as the existing `mustEnv(cur, ...)`);
(b) the test wrappers call them as `fooWith(cross(cur), ...)`, same shape as the existing
`CreateMarket(cross(cur), ...)` but on an unexported function. If either is rejected,
send me the exact error; the fix is local to `actions.gno`/`actions_test.gno`.

## 6. Remaining limitations
No real GRC20/registry adapter (Stage B). Real token compatibility, allowance
semantics, on-chain transaction rollback (F4), and Onyx behaviour are unproven.
Market creation still always fails in production (by design, fail-closed). Oracle
price truth is not authenticated. Third-party audit not done. Stage B must: implement
the adapter behind `productionResolver(cur)` (cheap, side-effect free, built per call),
decide the token allowlist/trust policy, add real-token integration tests including
the exported entry points and panic-inside-registry rollback, and resolve how builds
fetch GRC20 dependencies.
