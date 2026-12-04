#!/usr/bin/env python3
"""Confirm the code that would be deployed is byte-identical to the Stage B package
that was verified (MANIFEST_STAGE_B_VERIFIED.sha256, the manifest as owner-verified on Windows).

  python tools/verify_source_unchanged.py

Checks every non-documentation file (.gno, .toml, .py, .sha256 helpers excluded) against the
verified manifest. Documentation files (.md, .txt) may differ: the docs were edited after
verification and that is expected. Exit code 0 only if every code file is identical.
Also prints the SHA-256 of each file in the two deployment directories.
Stdlib only."""
import hashlib, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
VERIFIED = "MANIFEST_STAGE_B_VERIFIED.sha256"
DOC_EXT = (".md", ".txt")
SKIP = {"MANIFEST.sha256", VERIFIED, "MANIFEST_STAGE_A.sha256"}
DEPLOY_DIRS = ["p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb",
               "r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb"]


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def main():
    want = {}
    with open(os.path.join(ROOT, VERIFIED), encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\r\n")
            if line:
                d, rel = line.split("  ", 1)
                want[rel] = d
    bad = 0
    checked = 0
    for rel, d in sorted(want.items()):
        if rel in SKIP or rel.endswith(DOC_EXT):
            continue
        p = os.path.join(ROOT, rel)
        checked += 1
        if not os.path.isfile(p):
            print("MISSING  ", rel); bad += 1
        elif sha(p) != d:
            print("MODIFIED ", rel); bad += 1
    # new code files that were not in the verified package (tools added later are reported, not fatal)
    for dd in DEPLOY_DIRS:
        for n in sorted(os.listdir(os.path.join(ROOT, dd))):
            rel = dd + "/" + n
            if rel not in want:
                print("EXTRA in deploy dir:", rel); bad += 1
    print("deployment directories (sha256  file):")
    for dd in DEPLOY_DIRS:
        for n in sorted(os.listdir(os.path.join(ROOT, dd))):
            print("  %s  %s/%s" % (sha(os.path.join(ROOT, dd, n)), dd, n))
    print("source-unchanged: %s (%d code files compared to %s)" % ("OK" if not bad else "MISMATCH", checked, VERIFIED))
    return 0 if not bad else 1


if __name__ == "__main__":
    sys.exit(main())
