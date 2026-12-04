# ARCHITECTURE — Milestone 02

## Stage B additions

- `grc20_adapter.gno` -- `productionResolver(cur)` returns a per-call `grc20Resolver{cur}`; `Resolve(key)` validates the registry key, calls `grc20reg.Get`, checks decimals 0-18, returns a `grc20Collateral` bound to the live `cur`. It never outlives the call (no package-level realm value).
- `market_args.gno` -- `CreateMarketSimple` builds `pcribb.RiskConfig` from primitives and calls the same `createMarketWith(cur, productionResolver(cur), ...)`.
- `views.gno` -- read-only JSON views and share previews (pure functions on copies; accrual to a caller-supplied height).
- Vendored: `p/nt/grc20/v0` and deps, `r/nt/grc20reg/v0` (v1.8.0, unmodified). On a real chain these are the deployed packages; vendoring exists only so `gno test` resolves offline.
- Test-only: `r/test/cribbtok`, `r/test/cribbtok8` token realms.



## Packages
- `p/.../cribb` (Milestone 01, unchanged): types and all pure math. The realm
  calls it for risk validation, interest accrual, share conversion, price
  validation, health, borrow capacity and liquidation sizing. It is never
  edited; the realm only adds accounting identities around it.
- `r/.../cribb`: stateful realm. All business logic is methods on `Engine`
  (engine.gno, oracle.gno). Entry points (actions.gno) only: authenticate,
  read attached coins, build an `Env`, call the engine, and **panic on any
  error** so the VM reverts the transaction including attached coins.

`Env{Caller, Self, Height, Bank}` carries everything chain-specific. `Bank`
(`NativeBank`) and the collateral token (`CollateralToken`) are interfaces; the
chain adapter lives only in actions.gno, fakes live in tests.

## Market storage (`MarketState`, AVL keyed by zero-padded id)
`ID, TokenPath, Creator, CreatedHeight, InitialConfig` (frozen copy), `M`
(Milestone 01 `Market`), `Cash`, `TotalCollateral`, `BadDebtAssets`,
`ReserveAbsorbed`, `Paused`, `MinQuorum`, `Price`, `HasPrice`, `OracleTripped`.
A token path maps to at most one market (`tokenIndex`), preventing duplicates.
There is no function that changes `M.Config`, `InitialConfig` or `TokenPath`;
`checkMarket` additionally fails any operation if `M.Config != InitialConfig`.

## Position storage
`pcribb.Position{SupplyShares, BorrowShares, CollateralAmount}` keyed
`marketID/address`. Positions are per market; nothing links markets.

## Oracle
Global admin-managed reporter registry (max 32), per-market quorum chosen at
creation. One latest observation per (market, reporter), height = chain height.
Fresh = `height <= now && now-height <= MaxPriceAgeBlocks`. Quorum counts
registered reporters with a fresh non-zero observation, once each. Aggregate =
median; even count = `a + (b-a)/2` (floor of the mean of the two middle sorted
values). The aggregate (height = now) is checked with M01 `ValidatePrice`
against the last accepted price; a jump beyond `MaxPriceJumpBps` sets
`OracleTripped` (price kept but unusable). `RecoverOracle` (admin only) takes the
current fresh-quorum median as new baseline; the admin supplies no price.
Borrow, WithdrawCollateral and Liquidate require: price exists, not tripped,
age <= max, and **current** fresh quorum >= `MinQuorum`.

## Native coin flow
All incoming ugnot (Supply, Repay, Liquidate) must be exactly one `ugnot` coin,
positive; other entry points reject any attached coin. The realm balance already
contains attached coins when the call runs; accounting credits them once.
Outgoing sends (Withdraw, Borrow, Repay/Liquidate refunds) happen after state is
committed; failure restores a snapshot.

## Global solvency model
Per market: `Cash == TotalSupplyAssets + TotalReserves - TotalBorrowAssets`
(checked after every change; note borrow may exceed supply by at most the
reserves, so "borrow <= supply" from the brief is replaced by
"borrow <= supply + reserves"). Lendable liquidity = `max(0, Supply - Borrow)`
(reserves excluded, borrowed funds excluded). Global: `totalCash = Σ market.Cash`
and before any send: `realm balance >= totalCash_after + outgoing`, i.e. the
real balance must back all accounted cash. Raw transfers to the realm address
are ignored by accounting (donations cannot move share prices).

## Collateral custody
Deposit: allowance-backed `TransferFrom`, balance measured before/after, exact
delta required, then credit. Outgoing: state committed, `Transfer`, balance
delta verified, snapshot restored on failure. Before sending, the realm's token
balance must cover the market's accounted collateral.

## Token resolution (per call)
The engine never reads a package-level resolver. `Env.Tokens` (a `TokenResolver`)
is supplied by the chain adapter per call: every exported entry point obtains it from
`productionResolver(cur)` and the engine uses it only through `Env.resolver()`, which
fails closed (`ErrTokenRegistryUnverified`) when no resolver is present. There is no
resolver or factory variable. The four entry points that can reach a token are thin
wrappers over unexported `*With` bodies that take the resolver as a parameter; tests
pass fakes there, production passes `productionResolver(cur)`. A `realm` value cannot
be persisted by the VM, so a resolver that needs `cur` must be per call by
construction. Today `productionResolver` returns the fail-closed resolver; the real
Onyx GRC20 adapter is Stage B. See BUILD_STATUS.md "Stage A FINAL audit".

## Interest and shares
M01 virtual-share conversions with the roundings documented there (deposit/redeem
round down for the user, withdraw/borrow round up against the user). Interest
accrues through M01 `AccrueInterest` before every action; reserves come from a
fraction of interest. The last borrower owes exactly `TotalBorrowAssets`; other
positions owe `min(DebtAssets, TotalBorrowAssets)`.

## Liquidation
Requires valid oracle; allowed while paused. M01 `CalcLiquidation` sizes it
(50% close factor, bonus, dust rule, collateral bound). Borrow shares burned:
all if repay == debt, else `SharesForRepay` (round down). Collateral to the
liquidator; unused ugnot refunded.

## Bad debt
If collateral reaches 0 with debt left: (1) reserves absorb as much as possible
(borrow and reserves both fall, cash unchanged); (2) the rest `u` goes to
`BadDebtAssets` and is removed from BOTH `TotalBorrowAssets` and
`TotalSupplyAssets` (lender claims fall by `u`, cash unchanged); the position's
borrow shares are burned. A market with `BadDebtAssets > 0` is *impaired*:
Supply, Borrow and DepositCollateral are blocked; Repay, lender Withdraw,
WithdrawCollateral (if healthy and priced) and Liquidate stay available. **No
recovery or insurance mechanism exists**; written-off losses are permanent.

## Pause
Blocks Supply, Borrow, DepositCollateral, WithdrawCollateral. Allows Repay,
lender Withdraw, Liquidate (valid oracle required), SubmitPrice.

## Admin
One administrator (initial = namespace owner address), changeable only via
`ProposeAdmin` + `AcceptAdmin`. Powers: add/remove reporters, pause/unpause,
oracle recovery. No power over funds, positions, accounting, token or config.
Actions are persisted as `AuditRecord`s (no `chain.Emit`).
