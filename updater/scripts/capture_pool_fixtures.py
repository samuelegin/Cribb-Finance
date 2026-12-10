#!/usr/bin/env python3
"""READ-ONLY. Saves the RAW qeval output of the GnoSwap pool calls the on-chain TWAP updater needs, so the live reader can
be written and tested against REAL Onyx output instead of guessed formats. Sends no transaction and needs no key.

  python scripts/capture_pool_fixtures.py [--slots 6] [--gnokey PATH]

Writes updater/test/fixtures/onyx-pool/*.txt (raw gnokey stdout) and meta.txt. Retries transient DNS/network errors."""
import argparse, json, os, subprocess, sys, time, urllib.request
from datetime import datetime, timezone

RPC = "https://rpc.onyx.testnets.gno.land:443"
POOL = "gno.land/r/gnoswap/pool"
PATH = "gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:3000"
ap = argparse.ArgumentParser()
ap.add_argument("--slots", type=int, default=6, help="observation slots 0..N-1 to capture")
ap.add_argument("--gnokey", default="gnokey")
a = ap.parse_args()
out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "test", "fixtures", "onyx-pool")
os.makedirs(out_dir, exist_ok=True)

def query(expr):
    for attempt in range(1, 11):
        r = subprocess.run([a.gnokey, "query", "vm/qeval", "-remote", RPC, "-data", expr], capture_output=True, text=True)
        if r.returncode == 0:
            return r.stdout
        err = (r.stderr or r.stdout).strip().splitlines()
        print("  attempt %d failed: %s" % (attempt, err[1][:100] if len(err) > 1 else (err[0][:100] if err else "?")))
        time.sleep(3)
    return None

calls = [("slot0", f'{POOL}.GetSlot0("{PATH}")'),
         ("liquidity", f'{POOL}.GetLiquidity("{PATH}")'),
         ("consult_1800", f'{POOL}.OracleConsult("{PATH}", 1800)'),
         ("observe_1800_0", f'{POOL}.Observe("{PATH}", []uint32{{1800, 0}})')]
calls += [(f"observation_{i}", f'{POOL}.GetObservationAt("{PATH}", {i})') for i in range(a.slots)]

meta = {"capturedAtUtc": datetime.now(timezone.utc).isoformat(), "rpc": RPC, "pool": PATH}
try:  # chain time/height next to the capture, so the fixture is a coherent snapshot
    s = json.load(urllib.request.urlopen(RPC.replace(":443", "") + "/status", timeout=15))["result"]["sync_info"]
    meta["latestBlockHeight"], meta["latestBlockTime"] = s["latest_block_height"], s["latest_block_time"]
except Exception as e:
    meta["statusError"] = str(e)[:120]
ok = True
for name, expr in calls:
    text = query(expr)
    path = os.path.join(out_dir, name + ".txt")
    if text is None:
        print("FAILED :", name); ok = False; continue
    open(path, "w", newline="\n").write(text)
    print("saved  :", name, "(%d bytes)" % len(text))
open(os.path.join(out_dir, "meta.txt"), "w").write(json.dumps(meta, indent=1) + "\n")
print("\nDone. Upload the files in", os.path.normpath(out_dir), "(or paste their contents).")
sys.exit(0 if ok else 1)
