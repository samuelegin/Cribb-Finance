#!/usr/bin/env python3
"""Write MANIFEST.sha256 for the extracted package (stdlib only). Verify with tools/verify_manifest.py.
  python tools/make_manifest.py
Format: "<sha256>  <relative/path>" (forward slashes), sorted, excludes MANIFEST.sha256 itself and __pycache__."""
import hashlib, os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
rows = []
for d, dirs, files in os.walk(ROOT):
    dirs[:] = sorted(x for x in dirs if x != "__pycache__")
    for n in sorted(files):
        rel = os.path.relpath(os.path.join(d, n), ROOT).replace(os.sep, "/")
        if rel == "MANIFEST.sha256":
            continue
        h = hashlib.sha256(open(os.path.join(d, n), "rb").read()).hexdigest()
        rows.append((rel, h))
rows.sort()
with open(os.path.join(ROOT, "MANIFEST.sha256"), "w", encoding="utf-8", newline="\n") as f:
    for rel, h in rows:
        f.write("%s  %s\n" % (h, rel))
print("MANIFEST.sha256 written:", len(rows), "files")
