# Proposal (NOT implemented): on-chain caps for `maxPriceAgeBlocks` and `maxPriceJumpBps`

Status: proposal only. No contract file was changed and the manifests are untouched.

## Problem
`createMarket` (engine.gno) calls `pcribb.ValidateRiskConfig`, which only requires `MaxPriceAgeBlocks != 0`, `MaxPriceJumpBps != 0` and `MaxPriceJumpBps <= 10000`. Market creation is permissionless and one market exists per token, so a creator can choose an effectively unbounded price age (a dead price stays usable) or a 100% jump band (the breaker never trips). The updater refuses such markets, but that protects nothing on chain. The frontend form also accepts any age >= 1 and jump up to 100%.

## Smallest safe change
Enforce in the **realm** (not the pure package) at the single entry point:
```go
// storage.gno
const (
    MaxMarketPriceAgeBlocks uint64 = <N>    // N chosen after measuring Onyx block time, see below
    MaxMarketPriceJumpBps   uint64 = 2000   // 20%, matches the updater default
)
// engine.go createMarket, directly after ValidateRiskConfig:
if cfg.MaxPriceAgeBlocks > MaxMarketPriceAgeBlocks || cfg.MaxPriceJumpBps > MaxMarketPriceJumpBps {
    return 0, pcribb.ErrInvalidOracleParams
}
```
About 8 lines plus tests (reject cap+1 and accept cap, for both fields, through `createMarket` and `CreateMarketSimple`). Every creation path (`CreateMarket`, `CreateMarketSimple`) goes through `createMarketWith` -> `eng.createMarket`, so one check covers both. Existing realm tests use age 1000 and jump 2000, so they pass as-is if `N >= 1000`.
Why the realm and not `ValidateRiskConfig`: the pure package is shared and has its own manifest and tests; changing it widens the blast radius for no gain. Config is frozen at creation (`InitialConfig`, and `M.Config` must equal it), so a creation-time cap is a complete enforcement.
Suggested `N`: about 1 hour of blocks. It must stay comfortably above two cron intervals. Measure first (`/status` timestamps) because Onyx block time is not documented in this repository.

## Effect on existing markets and compatibility (decide before implementing)
- **Deployed realms are immutable.** A change cannot patch the deployed path; it requires a new package path (the repository itself notes that re-uploading different content to a path is unverified). Therefore:
  - existing markets in the current realm are **unaffected and stay uncapped**;
  - the new realm starts with **no markets, positions or deposits**; nothing migrates;
  - `realmPath` (views.gno) and `RealmAddress()` change, so GRC20 allowances must be re-granted, and frontend (`VITE_REALM`, `VITE_REALM_ADDR`) and updater (`REALM`) configuration must change;
  - the admin constant is tied to the namespace and stays; the deployer must still be the namespace owner;
  - the manifests, `STAGE_A_DIFF.md`, mutation checks and the Windows verification would have to be redone.
- Markets in the current realm that violate the caps would have to be left alone or abandoned; the cap cannot be applied retroactively.
- If the current deployment is only a testnet demo, the cheapest option is to carry the cap in the next planned realm redeploy rather than deploy a new realm for this alone. Until then the updater's `UNSAFE_MARKET_CONFIG` check and a manual read of `MarketJSON(...).config` are the only controls.

## Is `InvalidatePrice` necessary?
Not for the controlled demo; it is a useful but optional addition.
- When the source fails the updater stops sending; the last aggregate remains usable until `maxPriceAgeBlocks` passes. With a short max age (a few cron intervals) the exposure window is bounded by that age.
- Existing levers: the admin can `RemoveReporter` the updater (with quorum 1 and no other fresh reporter the market becomes unusable at once; it is global and does not delete the observation) and `PauseMarket` (blocks new borrows; liquidation still runs on the price).
- What it would add: a market-scoped, immediate "stop trusting this price" without touching the global registry. Smallest form: admin-only `InvalidatePrice(marketID)` that sets the tripped flag (no new state; recovery through the existing `RecoverOracle`). A reporter-callable version would let a compromised or buggy updater freeze borrowing, withdrawals and liquidations, a new denial-of-service lever, so if added it should be admin-only (or reporter-callable only with the same effect as an out-of-band submission). Same redeploy constraints as above.
