#!/usr/bin/env python3
"""Stage A verification helper for Cribb Finance (cross-platform, stdlib only).

  python tools/stage_a_checks.py static
      Source-level guard: the realm must have no package-level mutable
      resolver/factory. Allowed package-level vars in production files are
      exactly `initialAdmin` and `eng` (neither is a resolver). Also checks
      that no production file references a test-only symbol (the realm loads
      without its _test.gno files).

  python tools/stage_a_checks.py mutate --dry-run
      Applies each mutation to a scratch COPY and only checks that the
      mutation anchor matches exactly once (no `gno` needed).

  python tools/stage_a_checks.py mutate
      First checks the UNMUTATED realm is green. Then, for each mutation,
      applies it to a scratch copy and runs `gno test -v ./r/<ns>/cribb`; the
      listed tests must FAIL by assertion. A mutant where no test ran, or the
      run aborted without a `--- FAIL:` line, is reported INVALID, never as
      caught. Your working tree is never modified. Needs `gno` on PATH and
      GNOROOT set (see VERIFY_WINDOWS.md).

Exit code 0 only if every check behaved as expected.
"""
import os, re, shutil, subprocess, sys, tempfile

NS = "g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm"
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
REALM = os.path.join("r", NS, "cribb")
PURE = os.path.join("p", NS, "cribb")

ALLOWED_PKG_VARS = {"initialAdmin", "eng"}


def read(p):
    with open(p, encoding="utf-8", newline="") as f:
        return f.read()


def prod_files(root):
    d = os.path.join(root, REALM)
    return [os.path.join(d, n) for n in sorted(os.listdir(d))
            if n.endswith(".gno") and not n.endswith("_test.gno")
            and not n.endswith("_filetest.gno")]


def static(root):
    ok = True
    for f in prod_files(root):
        src = read(f)
        # strip comments so prose cannot trigger or hide a match
        code = re.sub(r"//[^\n]*", "", src)
        code = re.sub(r"/\*.*?\*/", "", code, flags=re.S)
        names = []
        for m in re.finditer(r"^var\s+(\w+)", code, re.M):
            names.append(m.group(1))
        for blk in re.finditer(r"^var\s*\((.*?)^\)", code, re.M | re.S):
            names += re.findall(r"^\s*(\w+)\b", blk.group(1), re.M)
        bad = [n for n in names if n not in ALLOWED_PKG_VARS]
        if bad:
            ok = False
            print("FAIL %s: unexpected package-level var(s): %s" % (os.path.basename(f), bad))
        if re.search(r"(?i)resolverfactory|resolver\s*=\s*func", code):
            ok = False
            print("FAIL %s: resolver factory/variable pattern present" % os.path.basename(f))
        for sym in ("actResolver", "fakeToken", "newFakeToken", "fakeResolver"):
            if sym in code:
                ok = False
                print("FAIL %s: production file references test symbol %s" % (os.path.basename(f), sym))
    print("static:", "OK" if ok else "FAILED")
    return ok


# ---------------------------------------------------------------------------
# Mutations.
#
# RULE: a mutant must be SELF-CONTAINED. `gno test` loads the realm package
# WITHOUT its _test.gno files, so a mutated production file must never refer to
# test-only symbols (actResolver, fakeToken, newFakeToken, tSelf, pathA, ...).
# An earlier version did, which aborted the VM at package load (nothing ran, no
# `--- FAIL:` line). `mutate` now refuses such a mutant up front.
#
# Every permissive mutant uses MUT_TYPES: a resolver that happily resolves ANY
# path to a 6-decimal token whose transfers "succeed" without moving anything.
# With it, the regression shows up as a failed ASSERTION (the production
# fail-closed tests expect ErrTokenRegistryUnverified), not as a panic.
# ---------------------------------------------------------------------------
MUT_TYPES = """

// ---- MUTATION SCAFFOLD (scratch copy only) ----
type mutPermissiveToken struct{}

func (mutPermissiveToken) Decimals() uint8                                { return 6 }
func (mutPermissiveToken) BalanceOf(addr address) uint64                  { return 0 }
func (mutPermissiveToken) TransferFrom(from, to address, amt uint64) error { return nil }
func (mutPermissiveToken) Transfer(to address, amt uint64) error          { return nil }

type mutPermissiveResolver struct{}

func (mutPermissiveResolver) Resolve(path string) (CollateralToken, error) {
	return mutPermissiveToken{}, nil
}
"""

ENTRY_TEST = "TestActionTokenEntryPointsFailClosedWithProductionResolver"

# (name, file, old, new, text appended to file, tests that MUST fail,
#  tests that MAY also fail (anything else failing is reported))
MUTATIONS = [
    ("production resolver made permissive",
     "actions.gno",
     "func productionResolver(cur realm) TokenResolver {\n\treturn unverifiedTokenResolver{}\n}",
     "func productionResolver(cur realm) TokenResolver {\n\treturn mutPermissiveResolver{}\n}",
     MUT_TYPES,
     ["TestProductionResolverFailsClosed",
      "TestActionCreateMarketFailsClosedWithProductionResolver",
      ENTRY_TEST],
     []),
    ("nil Env.Tokens falls back to a permissive resolver instead of fail-closed",
     "tokens.gno",
     "if env.Tokens == nil {\n\t\treturn unverifiedTokenResolver{}\n\t}\n\treturn env.Tokens",
     "if env.Tokens == nil {\n\t\treturn mutPermissiveResolver{}\n\t}\n\treturn env.Tokens",
     MUT_TYPES,
     ["TestMissingResolverFailsClosedOnCreateMarket",
      "TestMissingResolverFailsClosedOnTokenOperations"],
     []),
    ("CreateMarket entry point bypasses production resolver",
     "actions.gno",
     "return createMarketWith(cur, productionResolver(cur), collateralTokenPath, cfg, minOracleQuorum)",
     "return createMarketWith(cur, mutPermissiveResolver{}, collateralTokenPath, cfg, minOracleQuorum)",
     MUT_TYPES,
     ["TestActionCreateMarketFailsClosedWithProductionResolver"],
     []),
    ("DepositCollateral entry point bypasses production resolver",
     "actions.gno",
     "depositCollateralWith(cur, productionResolver(cur), marketID, amount)",
     "depositCollateralWith(cur, mutPermissiveResolver{}, marketID, amount)",
     MUT_TYPES,
     [ENTRY_TEST],
     []),
    ("WithdrawCollateral entry point bypasses production resolver",
     "actions.gno",
     "withdrawCollateralWith(cur, productionResolver(cur), marketID, amount)",
     "withdrawCollateralWith(cur, mutPermissiveResolver{}, marketID, amount)",
     MUT_TYPES,
     [ENTRY_TEST],
     []),
    ("Liquidate entry point bypasses production resolver",
     "actions.gno",
     "return liquidateWith(cur, productionResolver(cur), marketID, borrower, minCollateralOut)",
     "return liquidateWith(cur, mutPermissiveResolver{}, marketID, borrower, minCollateralOut)",
     MUT_TYPES,
     [ENTRY_TEST],
     []),
    ("deposit exact-delta check removed (security-preservation canary)",
     "engine.gno",
     "if after < before || after-before != amount {",
     # NOT `if false {`: a constant condition made Gno abort at package load
     # (nil pointer dereference, no test ran). This keeps a NON-constant
     # condition but drops the under-delivery half of the exact-delta check, so
     # a fee-on-transfer token is no longer rejected by it (the later
     # `after < newTotalColl` guard then returns ErrCollateralInsolvent, a
     # different error, which TestDepositCollateral's wantErr rejects).
     "if after < before || after-before > amount {",
     "",
     ["TestDepositCollateral"],
     []),
]

# Mutations that are only counted as caught under the strict rule below.
# (1-6 keep the original rule.)
STRICT = {"deposit exact-delta check removed (security-preservation canary)"}
STRICT_ABORT_MARKERS = ("runtime error", "nil pointer", "panic:", "goroutine ")

TEST_SYMBOLS = ("actResolver", "fakeToken", "newFakeToken", "fakeResolver",
                "fakeBank", "tSelf", "pathA", "pathB", "newWorld")


def run_gno(cwd):
    r = subprocess.run(["gno", "test", "-v", "./" + REALM.replace(os.sep, "/")],
                       cwd=cwd, capture_output=True, text=True)
    out = r.stdout + r.stderr
    return r.returncode, out, set(re.findall(r"--- FAIL: (\w+)", out)), \
        len(re.findall(r"--- PASS: ", out)), len(re.findall(r"=== RUN", out))


def tree_copy():
    work = tempfile.mkdtemp(prefix="cribb-mut-")
    dst = os.path.join(work, "p")
    shutil.copytree(ROOT, dst, ignore=shutil.ignore_patterns(".git", "__pycache__"))
    return work, dst


def mutate(dry):
    ok = True

    if not dry:
        # Baseline: the UNMUTATED tree must be green, otherwise a "caught"
        # mutant proves nothing.
        work, dst = tree_copy()
        try:
            rc, out, failed, passes, runs = run_gno(dst)
        finally:
            shutil.rmtree(work, ignore_errors=True)
        if rc != 0 or failed or runs == 0:
            print("FAIL baseline: unmutated tree is not green (rc=%d, failed=%s, ran=%d)\n%s"
                  % (rc, sorted(failed), runs, out[-1500:]))
            return False
        print("baseline    unmutated realm: %d PASS lines, 0 FAIL" % passes)

    for name, fname, old, new, append, must_fail, may_fail in MUTATIONS:
        work, dst = tree_copy()
        try:
            path = os.path.join(dst, REALM, fname)
            src = read(path)
            crlf = "\r\n" in src
            fix = (lambda x: x.replace("\n", "\r\n")) if crlf else (lambda x: x)
            n = src.count(fix(old))
            if n != 1:
                ok = False
                print("FAIL [%s]: anchor matched %d times in %s (need exactly 1)" % (name, n, fname))
                continue
            mutated = src.replace(fix(old), fix(new)) + fix(append)
            leaked = [t for t in TEST_SYMBOLS if re.search(r"\b%s\b" % t, mutated)]
            if leaked:
                ok = False
                print("FAIL [%s]: mutated production file references test-only symbol(s) %s; "
                      "the realm loads without _test.gno files, so this mutant is invalid" % (name, leaked))
                continue
            with open(path, "w", encoding="utf-8", newline="") as f:
                f.write(mutated)
            if dry:
                # syntax-only parse of the mutant if gofmt is on PATH
                gf = shutil.which("gofmt")
                if gf:
                    pr = subprocess.run([gf, "-e", path], capture_output=True, text=True)
                    if pr.returncode != 0:
                        ok = False
                        print("FAIL [%s]: mutant does not parse: %s" % (name, pr.stderr[:300]))
                        continue
                print("anchor ok   [%s]" % name)
                continue

            rc, out, failed, passes, runs = run_gno(dst)
            if runs == 0:
                ok = False
                print("FAIL [%s]: INVALID MUTANT, no test ran (build/load error), not counted as caught\n%s"
                      % (name, out[-1500:]))
                continue
            if rc != 0 and not failed:
                ok = False
                print("FAIL [%s]: run aborted with no `--- FAIL:` line (unrelated panic?), "
                      "not counted as caught\n%s" % (name, out[-1500:]))
                continue
            missing = [t for t in must_fail if t not in failed]
            extra = sorted(failed - set(must_fail) - set(may_fail))
            if name in STRICT:
                # Caught ONLY if each required test actually started, failed
                # via an ordinary `--- FAIL:` line, and the run shows no
                # panic / runtime-error / loader text anywhere.
                not_started = [t for t in must_fail
                               if not re.search(r"=== RUN\s+%s\b" % re.escape(t), out)]
                markers = [m for m in STRICT_ABORT_MARKERS if m in out]
                if not_started or markers:
                    ok = False
                    print("FAIL [%s]: INVALID (strict): not started=%s, abort markers=%s, "
                          "not counted as caught\n%s" % (name, not_started, markers, out[-1500:]))
                    continue
            if missing:
                ok = False
                print("FAIL [%s]: expected FAIL not seen for %s (failed: %s)" % (name, missing, sorted(failed)))
            else:
                msg = "caught      [%s] -> %s" % (name, sorted(failed))
                if extra:
                    msg += "\n            note: also failed (not predicted): %s" % extra
                print(msg)
        finally:
            shutil.rmtree(work, ignore_errors=True)
    print("mutate:", "OK" if ok else "FAILED")
    return ok


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in ("static", "mutate"):
        print(__doc__)
        sys.exit(2)
    good = static(ROOT) if sys.argv[1] == "static" else mutate("--dry-run" in sys.argv)
    sys.exit(0 if good else 1)
