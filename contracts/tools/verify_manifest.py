#!/usr/bin/env python3
"""Verify an extracted Cribb Stage A package against MANIFEST.sha256.

  python tools/verify_manifest.py

Reports files that are MISSING, have a different hash (MODIFIED), or are present
but not listed (EXTRA). Exit code 0 only if the tree matches exactly.
MANIFEST.sha256 lists every other file as "<sha256>  <relative/path>" (forward
slashes); it does not list itself. __pycache__ folders are ignored.
Stdlib only; run it from anywhere (it locates the package root itself).
"""
import hashlib, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MANIFEST = "MANIFEST.sha256"


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    mpath = os.path.join(ROOT, MANIFEST)
    if not os.path.isfile(mpath):
        print("FAIL: %s not found in %s" % (MANIFEST, ROOT))
        return 1
    want = {}
    with open(mpath, encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\r\n")
            if line:
                digest, rel = line.split("  ", 1)
                want[rel] = digest
    have = {}
    for d, dirs, files in os.walk(ROOT):
        dirs[:] = [x for x in dirs if x != "__pycache__"]
        for n in files:
            rel = os.path.relpath(os.path.join(d, n), ROOT).replace(os.sep, "/")
            if rel != MANIFEST:
                have[rel] = os.path.join(d, n)
    missing = sorted(set(want) - set(have))
    extra = sorted(set(have) - set(want))
    modified = sorted(r for r in want if r in have and sha(have[r]) != want[r])
    for r in missing:
        print("MISSING  ", r)
    for r in modified:
        print("MODIFIED ", r)
    for r in extra:
        print("EXTRA    ", r)
    ok = not (missing or modified or extra)
    print("manifest: %s (%d files listed, %d present)" % ("OK" if ok else "MISMATCH", len(want), len(have)))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
