#!/usr/bin/env python3
"""Stage B verification helper for Cribb Finance (stdlib only).

  python tools/stage_b_checks.py static
  python tools/stage_b_checks.py mutate --dry-run
  python tools/stage_b_checks.py mutate

Reuses the Stage A machinery (tools/stage_a_checks.py is NOT modified: it is part
of the immutable Stage A baseline). Only the mutant list differs: Stage A's first
mutant anchors on the Stage A body of productionResolver, which Stage B replaced
on purpose, so the Stage A list cannot be reused as-is.

Same rules as Stage A: every mutant is self-contained (no test-only symbols), the
unmutated baseline must be green first, and a mutant where no test ran or the
run aborted without `--- FAIL:` is INVALID, never "caught". Needs `gno` on PATH and
GNOROOT set. The working tree is never modified (scratch copies only).
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stage_a_checks as A

ENTRY_TEST = A.ENTRY_TEST
MT = A.MUT_TYPES

M = [
 ("production resolver made permissive", "actions.gno",
  "func productionResolver(cur realm) TokenResolver {\n\treturn newGRC20Resolver(cur)\n}",
  "func productionResolver(cur realm) TokenResolver {\n\treturn mutPermissiveResolver{}\n}", MT,
  ["TestProductionResolverFailsClosed", "TestActionCreateMarketFailsClosedWithProductionResolver", ENTRY_TEST,
   "TestGRC20CreateMarketRealToken"], None),
 ("nil Env.Tokens falls back to a permissive resolver", "tokens.gno",
  "if env.Tokens == nil {\n\t\treturn unverifiedTokenResolver{}\n\t}\n\treturn env.Tokens",
  "if env.Tokens == nil {\n\t\treturn mutPermissiveResolver{}\n\t}\n\treturn env.Tokens", MT,
  ["TestMissingResolverFailsClosedOnCreateMarket", "TestMissingResolverFailsClosedOnTokenOperations"], None),
 ("CreateMarket entry point bypasses production resolver", "actions.gno",
  "return createMarketWith(cur, productionResolver(cur), collateralTokenPath, cfg, minOracleQuorum)",
  "return createMarketWith(cur, mutPermissiveResolver{}, collateralTokenPath, cfg, minOracleQuorum)", MT,
  ["TestActionCreateMarketFailsClosedWithProductionResolver"], None),
 ("DepositCollateral entry point bypasses production resolver", "actions.gno",
  "depositCollateralWith(cur, productionResolver(cur), marketID, amount)",
  "depositCollateralWith(cur, mutPermissiveResolver{}, marketID, amount)", MT, [ENTRY_TEST], None),
 ("WithdrawCollateral entry point bypasses production resolver", "actions.gno",
  "withdrawCollateralWith(cur, productionResolver(cur), marketID, amount)",
  "withdrawCollateralWith(cur, mutPermissiveResolver{}, marketID, amount)", MT, [ENTRY_TEST], None),
 ("Liquidate entry point bypasses production resolver", "actions.gno",
  "return liquidateWith(cur, productionResolver(cur), marketID, borrower, minCollateralOut)",
  "return liquidateWith(cur, mutPermissiveResolver{}, marketID, borrower, minCollateralOut)", MT, [ENTRY_TEST], None),
 ("deposit exact-delta check weakened (canary)", "engine.gno",
  "if after < before || after-before != amount {", "if after < before || after-before > amount {", "",
  ["TestDepositCollateral"], None),
 # ---- new in Stage B ----
 ("adapter: uint64->int64 range guard weakened", "grc20_adapter.gno",
  "if amount > maxInt64 {\n\t\treturn 0, ErrBadAmount", "if amount > maxInt64+1 {\n\t\treturn 0, ErrBadAmount", "",
  ["TestGRC20AdapterUnits"], None),
 ("adapter: registry-key prefix check removed", "grc20_adapter.gno",
  "if k[:len(registryKeyPrefix)] != registryKeyPrefix {", "if len(k) < 0 {", "",
  ["TestValidTokenKey"], None),
 ("CreateMarketSimple: decimals range guard removed (uint8 wraparound)", "market_args.gno",
  "if collateralDecimals > uint64(pcribb.MaxCollateralDecimals) {", "if collateralDecimals > 1000 {", "",
  ["TestCreateMarketSimpleEqualsCreateMarket"], None),
 ("CreateMarketSimple: two risk fields swapped", "market_args.gno",
  "SlopeLowBps:             slopeLowBps,", "SlopeLowBps:             slopeHighBps,", "",
  ["TestCreateMarketSimpleEqualsCreateMarket"], None),
 ("PositionJSON ignores accrued interest", "views.gno",
  "m, accrued := marketAsOf(ms, asOfHeight)\n\tpos := eng.getPos(marketID, user)",
  "m, accrued := ms.M, false\n\tpos := eng.getPos(marketID, user)", "",
  ["TestPositionViewAccruesInterest"], None),
 ("PreviewSupplyShares uses the wrong conversion", "views.gno",
  "s, err := pcribb.SharesForSupplyDeposit(m, assets)\n\tcheck(err)",
  "s, err := pcribb.SharesForSupplyWithdraw(m, assets)\n\tcheck(err)", "",
  ["TestPreviewsEqualEngineResults"], None),
 ("oracle: reporter authorization check removed", "oracle.gno",
  "if !e.isReporter(env.Caller) {\n\t\treturn false, ErrNotReporter\n\t}",
  "if !e.isReporter(env.Caller) && env.Caller == \"\" {\n\t\treturn false, ErrNotReporter\n\t}", "",
  ["TestOracleNonReporterCannotSubmit"], None),
 ("oracle: recovery no longer requires a fresh quorum", "oracle.gno",
  "if uint64(len(prices)) < ms.MinQuorum {\n\t\treturn ErrOracleQuorum\n\t}\n\told := ms.Price.Price",
  "old := ms.Price.Price", "",
  ["TestOracleThinQuorumLiarTripsBreakerAndRecovery"], None),
 ("oracle: median replaced by the first fresh price", "oracle.gno",
  "next := pcribb.PriceObservation{Price: medianOf(prices), Height: env.Height}",
  "next := pcribb.PriceObservation{Price: prices[0], Height: env.Height}", "",
  ["TestOracleOneLiarAmongThreeCannotMovePrice"], None),
]

A.TEST_SYMBOLS = A.TEST_SYMBOLS + ("gAddr", "keyCTK", "keyCTK8", "newGWorld", "gWorld", "xSubmitPrice")

import re, shutil, subprocess

ABORT = ("runtime error", "nil pointer", "goroutine ")


def run_named(cwd, names):
    """Run only the named tests (isolated from every other test)."""
    pat = "^(" + "|".join(names) + ")$"
    r = subprocess.run(["gno", "test", "-v", "-run", pat, "./" + A.REALM.replace(os.sep, "/")],
                       cwd=cwd, capture_output=True, text=True)
    out = r.stdout + r.stderr
    return r.returncode, out


def mutate(dry):
    """Like Stage A's mutate, but each mutant's required tests run ISOLATED.

    Why: the Gno test runner stops the whole run at the first uncaught hard
    panic, so with a broken resolver an early integration test can abort the run
    before later fail-closed tests ever start. A mutant counts as caught only if
    EACH named test started, ended with an ordinary `--- FAIL:` line, and the
    isolated run shows no runtime-error / nil-pointer / goroutine text.
    """
    ok = True
    if not dry:
        work, dst = A.tree_copy()
        try:
            rc, out, failed, passes, runs = A.run_gno(dst)
        finally:
            shutil.rmtree(work, ignore_errors=True)
        if rc != 0 or failed or runs == 0:
            print("FAIL baseline: unmutated tree is not green (rc=%d, failed=%s, ran=%d)\n%s"
                  % (rc, sorted(failed), runs, out[-1500:]))
            return False
        print("baseline    unmutated realm: %d PASS lines, 0 FAIL" % passes)
    for name, fname, old, new, append, must_fail, _ in M:
        work, dst = A.tree_copy()
        try:
            path = os.path.join(dst, A.REALM, fname)
            src = A.read(path)
            if src.count(old) != 1:
                ok = False
                print("FAIL [%s]: anchor matched %d times in %s (need exactly 1)" % (name, src.count(old), fname))
                continue
            mutated = src.replace(old, new) + append
            leaked = [t for t in A.TEST_SYMBOLS if re.search(r"\b%s\b" % t, mutated)]
            if leaked:
                ok = False
                print("FAIL [%s]: mutated production file references test-only symbol(s) %s" % (name, leaked))
                continue
            with open(path, "w", encoding="utf-8", newline="") as f:
                f.write(mutated)
            if dry:
                print("anchor ok   [%s]" % name)
                continue
            # the same tests must pass on the unmutated tree is covered by the baseline
            rc, out = run_named(dst, must_fail)
            bad = []
            for t in must_fail:
                if not re.search(r"=== RUN\s+%s\b" % re.escape(t), out):
                    bad.append("%s: did not start" % t)
                elif not re.search(r"--- FAIL: %s\b" % re.escape(t), out):
                    bad.append("%s: no --- FAIL line" % t)
            marks = [m for m in ABORT if m in out]
            if marks:
                bad.append("abort markers %s" % marks)
            if bad:
                ok = False
                print("FAIL [%s]: not counted as caught: %s\n%s" % (name, bad, out[-1200:]))
            else:
                print("caught      [%s] -> %s" % (name, must_fail))
        finally:
            shutil.rmtree(work, ignore_errors=True)
    print("mutate:", "OK" if ok else "FAILED")
    return ok


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in ("static", "mutate"):
        print(__doc__)
        sys.exit(2)
    good = A.static(A.ROOT) if sys.argv[1] == "static" else mutate("--dry-run" in sys.argv)
    sys.exit(0 if good else 1)
