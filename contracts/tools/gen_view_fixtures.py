#!/usr/bin/env python3
"""Regenerate frontend/tests/fixtures/*.txt from the REAL view output of the realm.

  python tools/gen_view_fixtures.py [OUT_DIR]      (needs gno on PATH and GNOROOT set)

Runs TestPrintViewFixtures (views_test.gno) and stores every `FIXTURE|name|value`
line it prints. The frontend tests parse these exact strings, so a change in the
realm's JSON shape fails the frontend tests instead of silently breaking the UI.
"""
import os, re, subprocess, sys
NS = "g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm"
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "..", "frontend", "tests", "fixtures")
r = subprocess.run(["gno", "test", "-v", "-run", "^TestPrintViewFixtures$", "./r/%s/cribb" % NS],
                   cwd=ROOT, capture_output=True, text=True)
text = r.stdout + r.stderr
if r.returncode != 0:
    print(text[-2000:]); sys.exit(1)
os.makedirs(out_dir, exist_ok=True)
n = 0
for m in re.finditer(r"^FIXTURE\|([a-z_]+)\|(.*)$", text, re.M):
    with open(os.path.join(out_dir, m.group(1) + ".txt"), "w", encoding="utf-8", newline="") as f:
        f.write(m.group(2))
    n += 1
if n < 9:
    print("expected 9 fixtures, got", n); sys.exit(1)
print("fixtures written:", n, "->", out_dir)
