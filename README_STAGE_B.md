# Cribb Finance -- Stage B package

- `contracts/` -- Gno workspace (Stage A realm + Stage B additions). Start with `contracts/BUILD_STATUS.md` (top section).
- `frontend/` -- React/Vite app bound to the Stage B realm.
- `STAGE_B_REPORT.md` -- what was done, what is not, exact commands and results.
- `INTEGRATION_REPORT_M03_v2.md` -- the M03 report this session started from (history).

NOT deployed to Onyx. NOT audited. NOT production ready. NOT safe for real funds. Verified on Linux with the official Gno v1.8.0 release binary; the owner also reports a successful independent Windows run (manifest 96/96, pure tests, realm 60 PASS, static checks, mutations).

## Reproduce (Linux/macOS shell; needs `gno` v1.8.0 on PATH and `GNOROOT` = the v1.8.0 source tree, Python 3, Node 18+)
    cd contracts
    python3 tools/verify_manifest.py
    gno test -v ./p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
    gno test -v ./r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
    python3 tools/stage_b_checks.py static
    python3 tools/stage_b_checks.py mutate
    cd ../frontend && npm ci && npm test && npx vite build
Windows: same commands with `python` (see `contracts/VERIFY_WINDOWS.md`, Stage B quick reference); the owner has reported a passing Windows run.

Also run `python tools/verify_source_unchanged.py` (code files identical to the verified package).

## Deploying to the Onyx testnet
See `DEPLOYMENT_ONYX.md` (preflight findings, exact commands, verification checklist, recovery). Testnet only. The reporter-based oracle is a documented trust assumption and its improvement is deferred until testnet testing.
