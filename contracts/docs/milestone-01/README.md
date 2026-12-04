# Cribb Finance — Milestone 01 (Pure Math & Types)

> **UNAUDITED. NOT PRODUCTION READY. NOT APPROVED.**
> This archive was produced in an environment with **no Go or Gno toolchain**.
> The Gno tests have **never been executed by the author**. Compilation under
> Gno is **unverified**.

Cribb is a planned permissionless, isolated lending protocol on Gno.land
(Onyx testnet): lenders supply native GNOT and earn interest; borrowers post
GRC20 collateral and borrow GNOT; anyone can create a collateral market; each
market has independent accounting and risk parameters.

Milestone 01 delivers only the stateless math/type foundation. There is no
realm, no token or coin handling, no oracle, no frontend and no deployment.

## Layout

```
cribb-finance/
├── README.md, BUILD_STATUS.md, SECURITY_NOTES.md
├── p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb/   (pure package)
│   ├── gno.mod        module path + `gno 0.9` directive (see Setup)
│   ├── types.go       constants, errors, RiskConfig / Market / Position
│   ├── math.go        all math (no imports)
│   └── math_test.go   tests
├── r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb/README.md   (no code)
└── tools/             ADDED: Python cross-check (not Gno) + its output
```

`tools/` is an addition to the proposed structure: it holds an independent
Python big-integer check of the 192-bit algorithms and of the literal numbers
in `math_test.go`. It is evidence about the *algorithms*, not about Gno.

## Design summary

- **Types**: amounts are `uint64` (ugnot for GNOT; base units for collateral).
- **Arithmetic**: no imports. Products are computed in up to 192 bits by
  hand-written limb code; only the final result must fit in `uint64`.
  Every division states its rounding direction.
- **Shares**: Morpho-style virtual offsets (`+VirtualUnits` shares,
  `+1` asset). Zero-share mints/burns are rejected.
- **Rates**: kinked annual borrow rate; interest accrues in whole blocks;
  `borrow growth == lender growth + reserve growth` exactly.
- **Risk**: `LtvBps` (borrow limit) is strictly below
  `LiquidationThresholdBps` (liquidation trigger); threshold × (1+bonus) ≤ 1.
- **Oracle**: only sanity checks (zero, stale, future, jump). **Authenticity
  is not and cannot be established here.**
- **Liquidation**: 50% close factor, bonus, bounded by debt and collateral,
  bad debt reported (not handled).

## Setup (Windows 10, PowerShell)

Adjust the ZIP path if you saved it elsewhere.

```powershell
New-Item -ItemType Directory -Force -Path "C:\Users\user\gno-dev" | Out-Null
Expand-Archive -Path "$env:USERPROFILE\Downloads\cribb-finance-milestone-01.zip" -DestinationPath "C:\Users\user\gno-dev\" -Force
cd "C:\Users\user\gno-dev\cribb-finance\p\g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm\cribb"
gno test -v .
```

If `gno` rejects the `gno 0.9` line in `gno.mod`, the installed Gno is older
or newer than assumed: report the exact error and the output of `gno version`
rather than editing silently.

## Tests

`math_test.go` covers normal operation, zero values, maximum values, overflow
and underflow boundaries, division by zero, empty markets, donation/share
inflation, rounding invariants, accrual over many intervals, height
regression, oracle staleness/future/jump, healthy vs unhealthy positions,
partial liquidation, insufficient collateral and dust. See `BUILD_STATUS.md`.

Cross-check (optional, needs Python 3): `python tools/crosscheck.py`

## Current limitations

See `SECURITY_NOTES.md`. Highlights: `uint64` amounts (a market caps at about
18.4M GNOT of supply because shares are `supply × 1e6`, and 18-decimal
collateral caps at about 18.4 tokens); no oracle; simple (slow) division;
bad debt only reported; first price of a market is unauthenticated.
