#!/usr/bin/env python3
"""OPTIONAL, owner-approved fallback. NOT part of the default deployment path.

  python tools/make_deploy_staging.py <output_dir>

Copies the two deployment directories into <output_dir>/p/... and <output_dir>/r/... omitting
ONLY files ending in _test.gno or _filetest.gno. Every copied file is checked byte-for-byte
against MANIFEST_STAGE_B_VERIFIED.sha256 and a hash list is printed. No source line is changed.
Use only if `gnokey maketx addpkg -simulate only` on the full directories fails because of test
files (see DEPLOYMENT_ONYX.md, section 8), and only after the owner has decided to deploy
the production-only file set. Stdlib only."""
import hashlib, os, shutil, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DIRS = ["p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb", "r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb"]


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def main():
    if len(sys.argv) != 2:
        print(__doc__); return 2
    out = os.path.abspath(sys.argv[1])
    if os.path.exists(out) and os.listdir(out):
        print("refusing: output dir exists and is not empty:", out); return 2
    want = {}
    for line in open(os.path.join(ROOT, "MANIFEST_STAGE_B_VERIFIED.sha256"), encoding="utf-8"):
        line = line.rstrip("\r\n")
        if line:
            d, rel = line.split("  ", 1); want[rel] = d
    n_copied = n_omitted = 0
    for dd in DIRS:
        os.makedirs(os.path.join(out, dd), exist_ok=True)
        for n in sorted(os.listdir(os.path.join(ROOT, dd))):
            rel = dd + "/" + n
            if n.endswith("_test.gno") or n.endswith("_filetest.gno"):
                print("omitted  ", rel); n_omitted += 1; continue
            src = os.path.join(ROOT, rel)
            if want.get(rel) != sha(src):
                print("ABORT: %s does not match the verified manifest" % rel); return 1
            shutil.copyfile(src, os.path.join(out, rel))
            print("%s  %s" % (sha(src), rel)); n_copied += 1
    print("staging dir:", out, "| copied", n_copied, "| omitted", n_omitted, "test files")
    return 0


if __name__ == "__main__":
    sys.exit(main())
