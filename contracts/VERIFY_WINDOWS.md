# Verify on Windows (CMD) -- Gno v1.8.0

## Stage B (current package) — quick reference

This file's numbered steps below were written for the Stage A final drop and are kept. For the Stage B package, from the `contracts` folder, with the same toolchain (`gno` v1.8.0, `GNOROOT` set):
```
python tools\verify_manifest.py
python tools\verify_source_unchanged.py
gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
python tools\stage_b_checks.py static
python tools\stage_a_checks.py static
python tools\stage_b_checks.py mutate
```
Expected for Stage B: manifest `OK (… listed, … present)`, `source-unchanged: OK`, pure `ok` (32 PASS), realm `ok` (**60 PASS**, 0 FAIL; not 43), `static: OK` twice, `mutate: OK` with all **16** mutants caught. The ZIP layout is now `contracts\`, `frontend\` and the root documents, so run these from `contracts\`. Deployment steps: `..\DEPLOYMENT_ONYX.md`.

---


NOTE: these commands were validated on Linux against official Gno v1.8.0. They have not been run on Windows.
Prerequisites: Git, and Go 1.25.9 or newer on PATH (`go version`).

## 1. Build the official v1.8.0 `gno`
```
mkdir C:\gno-toolchain
cd /d C:\gno-toolchain
git clone --branch v1.8.0 --depth 1 https://github.com/gnolang/gno.git gno-v1.8.0
cd gno-v1.8.0
git describe --tags
go build -o C:\gno-toolchain\bin\gno.exe .\gnovm\cmd\gno
set GNOROOT=C:\gno-toolchain\gno-v1.8.0
set PATH=C:\gno-toolchain\bin;%PATH%
gno version
```
`git describe --tags` must print `v1.8.0`. (`gno version` prints `develop` for a source build; that is normal.)

## 2. Unpack the project (Windows 10/11 `tar` reads .zip)
```
mkdir C:\cribb
tar -xf "%USERPROFILE%\Downloads\cribb-finance-stage-a-final.zip" -C C:\cribb
cd /d C:\cribb
```

## 3. Run the tests
```
gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
```
Expected: each ends with a line starting `ok`. Count the passes:
```
gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb 2>&1 | find /c "--- PASS"
gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb 2>&1 | find /c "--- PASS"
```
Expected counts for the Stage A FINAL drop: `32` (pure) and `43` (realm: 36 through Milestone 03 + 7 in `resolver_test.gno`). The earlier drop reported 42 (6 resolver tests); the final drop replaced 2 factory tests with 3, so 43 is the documented, expected number. These counts were confirmed by the owner's Windows run (the auditor had no Gno).
Any `--- FAIL` or `FAIL` line means failure.

Do NOT use `gno test ./...` as the pass criterion: it also walks the vendored `p/nt/avl/v0/pager/v0`,
which fails identically in the original ZIP, and tries to download remote dependencies.

## 3b. Check the package is complete (do this first; no Gno needed)
```
python tools\verify_manifest.py
```
Must print `manifest: OK`. It names any MISSING, MODIFIED or EXTRA file (e.g. a dropped `tools\stage_a_checks.py`).

## 4. Stage A final extra checks (needs Python 3 on PATH; no Gno needed for the first)
```
python tools\stage_a_checks.py static
python tools\stage_a_checks.py mutate --dry-run
python tools\stage_a_checks.py mutate
```
`static` and `mutate --dry-run` must print `OK`. `mutate` (needs `gno` and `GNOROOT` set as in step 1)
first prints `baseline` (unmutated realm green), then runs 7 mutants on scratch copies and must print `caught` for all seven, then `mutate: OK`. A line starting `FAIL [..]: INVALID MUTANT` or `run aborted` means the mutant did not run a test; it is never counted as caught.
It never edits your working tree. A `FAIL` line shows which test did not catch a regression.

## 5. Confirm the pure package is unchanged
Compare with the original Stage A ZIP:
```
certutil -hashfile p\g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm\cribb\math.gno SHA256
certutil -hashfile p\g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm\cribb\math_test.gno SHA256
certutil -hashfile p\g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm\cribb\types.gno SHA256
certutil -hashfile p\g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm\cribb\gnomod.toml SHA256
```
Expected SHA-256 values are in `STAGE_A_FINAL_AUDIT.md` ("Pure package hashes").
