# Cribb oracle updater (experimental, Onyx testnet only, unaudited)

Off-chain cron job: GnoSwap ORACLE-grade TWAP -> checks -> `SubmitPrice(marketID, price)` -> verify the market aggregate on chain.
**Not deployed and never run against Onyx.** Tested with mocks and a Go-faithful simulator of the realm's oracle (`test/sim.mjs`); the previous README claimed a local `gnodev` run; I could not verify or repeat it here.
Companion documents: `REPORTERS.md` (registry, queries, preparation steps), `../contracts/PROPOSAL_MARKET_RISK_CAPS.md` (proposal only).

> **Mainnet reference price — not Onyx-native market pricing.**
> `api.gnoswap.io` reflects GnoSwap on the mainnet chain. A token with the same path on Onyx is a different asset with its own (or no) liquidity. Do not describe these prices as verified Onyx market prices. Requires `ACCEPT_MAINNET_REFERENCE=true`. GnoSwap itself calls TWAP prices informational only.

## Everything is disabled until a human establishes these facts
`assets.json` ships with **no enabled asset** and every value null. With zero enabled assets the updater logs `{"status":"IDLE","reason":"No assets enabled"}` and exits 0: it needs no quote/liquidity settings, API paths, RPC, reporter or wallet secrets, and it never fetches prices, connects to Onyx or signs. As soon as one asset is enabled, every validation below applies and the run fails closed. The config loader refuses to start an asset unless all of the following are filled in, and the run refuses any mismatch with the live market.
1. **Source path** (`sourcePath`): the token `path` exactly as the GnoSwap API returns it. The API path and the Onyx registry key are different identifiers and are configured separately (`sourcePath` vs `tokenKey`).
2. **Onyx token key** (`tokenKey`): the grc20reg key `<realm path>.<SYMBOL>` of the GNS token **on Onyx**, equal to the market's `tokenPath`.
3. **Intended asset**: a human confirms that Onyx token is the asset meant (not a look-alike).
4. **Decimals**: equal to the market's `collateralDecimals` (the realm checks token decimals at market creation; the updater re-checks on every run).
5. **Market exists** with that collateral and acceptable `maxPriceAgeBlocks`, `maxPriceJumpBps`, quorum 1.
6. **Liquidity policy** (next section).
Items 2-5 are recorded in `onyxVerification` (`tokenKey`, `decimals`, `marketCollateralMatches: true`, `intendedAsset`, `checkedBy`, `checkedAt`). That block is an operator attestation: the code cannot make it true. GNS is **not** enabled: nothing here has been checked against Onyx.

## Liquidity: what is and is not known
GnoSwap's TWAP documentation (docs.gnoswap.io/references/twap) uses a "TVL threshold" for pool grading but **does not document the `liquidity` field of the price API response**, and I found no authoritative description of it (USD? which pools? a pool or the token?). A third-party measurement of mainnet (gnoverse/gnoscope PR #423, 2026-09-29) found only five pools on the chain, so "liquidity" can be very thin, and it also reports pool observation cardinality of 1, i.e. the on-chain consult returned the spot tick at that time; whether the API's TWAP is computed differently is not established here.
Therefore:
- the updater does **not** treat `liquidity` as USD TVL and does not claim a reliable TVL check; the setting is `minLiquidity` in whatever units the field uses, and the log prints `liquidityRaw`;
- missing, non-string, zero, negative or non-decimal values are rejected (`LIQUIDITY_UNAVAILABLE`); no other field is substituted and nothing is computed;
- enabling requires `liquidityPolicy` (`meaning`, `evidence`, `verifiedBy`, `verifiedAt`): the operator must establish the meaning (e.g. written confirmation from GnoSwap, or reading the API implementation) and set a floor from at least a week of recorded values;
- until then keep the asset disabled. A sample of 2026-12-06 (GNS ~271,700, wugnot ~249,500) is one observation of an unexplained number, not a policy.

## Aggregate confirmation (post-transaction)
The market price is the median of all fresh registered reporters, so the updater verifies the aggregate, not just its own observation. After each broadcast (whatever the client reported) it:
1. reads our observation back and requires our price at a height >= the height read before sending;
2. reads `OracleJSON` at that observation's height and re-derives the aggregate with the contract's rules (`src/verify.js`: registered reporters only, fresh = `height <= now` and `now - height <= maxPriceAgeBlocks`, price != 0, median with `a + (b-a)/2`);
3. cross-checks its freshness result against the contract's own `fresh` flags;
4. reads the market and requires: not tripped, `priceHeight == our height`, `price == expected median`, `usable == true`, and **market price == the price we meant to submit**.
`CONFIRMED` only if all hold. Distinct failure codes: `TX_NOT_CONFIRMED`, `STATE_MOVED` (a newer observation/aggregate exists, history cannot be reconstructed), `FRESHNESS_DISAGREEMENT`, `QUORUM_NOT_MET`, `ORACLE_TRIPPED`, `AGGREGATE_NOT_UPDATED`, `AGGREGATE_MISMATCH`, `ORACLE_NOT_USABLE_AFTER_TX`, `AGGREGATE_DIVERGES_FROM_INTENDED`. The last one is deliberate policy for the demo: if a competing fresh reporter moved the median away from the intended price, the run is reported unhealthy even though the contract behaved correctly.
Before sending, `REQUIRE_SOLE_REPORTER=true` (default) rejects with `COMPETING_FRESH_REPORTER` if another registered reporter has a fresh observation; dry-run logs `projectedAggregate` and `otherFreshReporters`.

## Other checks (any failure: nothing is sent, log says UNHEALTHY, exit code 1)
Chain id and block age; reporter registered; quorum reachable; token key and decimals match the market; market max age/jump within updater limits; not tripped; token and wugnot both ORACLE-grade with liquidity above the operator floor; fresh; price within `minPrice..maxPrice` and the market's jump band.

## Freshness
The API gives no observation time or height for `usd`. `FRESHNESS_MODE=strict` (default) rejects every price. `series-heartbeat` accepts when the newest `last7d` point is younger than `MAX_SERIES_AGE_SECONDS`; that shows the API's history job is alive, **not** that `usd` is fresh. Using it relaxes the freshness requirement and is the owner's decision.

## Price
`price = floor(tokenUsd / wugnotUsd * 1e12)` (ugnot per whole token x 1e6), exact BigInt math. Example: 1 token = 0.25 GNOT -> `250000000000`. Price bounds matter most for the first price, which the realm accepts without any baseline.

## Gas budget (testnet)
Each update pays `GAS_FEE_UGNOT`; the default is 1 GNOT with `GAS_WANTED=30000000`, chosen without measurement. At worst that is 1 GNOT per transaction (the fee is a payment, not a limit I can show is refunded). Transactions are sent only when due (price moved >= `minChangeBps`, or heartbeat when the observation is half a max-age old), not every 5 minutes, but a volatile source can still send many.
Recommendation until measured: do not run with the defaults. (1) Read the minimum with `gnokey query auth/gasprice`. (2) Measure `SubmitPrice` with `-simulate only` and set `GAS_WANTED` to about 2x the simulated usage. (3) Set `GAS_FEE_UGNOT` to the minimum fee for that gas plus a small margin. (4) Fund the reporter for at most ~7 days of the worst case (`updates/day x fee`), e.g. at 1 GNOT/update and 24 updates/day that is already 168 GNOT, which shows why the default is unsuitable; at a measured fee it should be a small fraction of 1 GNOT. (5) Alert on low balance (not implemented; check `bank/balances` manually). `MAX_DEPOSIT_UGNOT` is a ceiling on storage deposit, not a payment.

## Railway
Service root = repository root (the updater imports parsers from `frontend/src/lib`, which have no dependencies). Root `package.json` exists only so the build detects Node 22; `railway.json` sets build `npm ci --prefix updater`, start `node updater/src/index.js`, schedule `*/5 * * * *` (UTC). Railway skips a run while the previous one is active; `RUN_TIMEOUT_SECONDS` forces exit. Never run a second copy with the same key. Use a separate Railway service; set variables from `.env.example`; `REPORTER_MNEMONIC` as a sealed secret (not needed while `DRY_RUN` is on). The mnemonic is never logged; error text is truncated.

## Safe defaults
`DRY_RUN=true` unless exactly `false`; no automatic deployment, reporter registration or contract call other than `SubmitPrice` from the reporter key; this repository contains no keys.

## Tripped or deviating market
If the real price moves beyond the market's jump limit the updater stops sending and the price goes stale. Recovery is manual: investigate; a reporter submits the verified price (this trips the breaker); the admin calls `RecoverOracle(marketID)`.

## On-chain behaviour (existing realm, unchanged)
Stale, tripped or under-quorum price blocks Borrow, WithdrawCollateral (even with no debt) and Liquidate. Repay, DepositCollateral and lender Withdraw do not need a price (other rules still apply).

## Frontend
Markets show two separate things: the on-chain oracle state (usable / stale / tripped / no price, authoritative) and the updater's source status (healthy / source unavailable / insufficient liquidity), which is shown only if an updater status feed (`VITE_UPDATER_STATUS_URL`, format in `frontend/src/lib/sourceStatus.js`) is configured and fresh. **No producer of that feed exists yet**, so the UI currently says "not reported (unverified)". Source health never disables any action; repayment is never blocked by the oracle or its source. The mainnet-reference disclosure is shown on every market page.

## Tests
`npm test` in this folder (mocks and simulator, no network). Frontend: `npm test` in `frontend/`.
