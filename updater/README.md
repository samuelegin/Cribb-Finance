# Cribb Finance — Oracle Updater

> **Demo note:** the demo deployment uses `../controlled-oracle/` instead. This updater is kept unchanged and is not scheduled.

> **Status:** Native Onyx GnoSwap TWAP reader implemented and tested. Automated price publication is disabled.

## 1. Purpose

The updater is an off-chain service intended to read a GnoSwap pool's time-weighted average price (TWAP), validate the observation and market conditions, and submit an accepted price to the Cribb realm.

The intended flow is:

1. Read the configured Onyx GnoSwap pool.
2. Validate pool identity, token ordering and fee tier.
3. Read and validate observations and TWAP data.
4. Check observation freshness and coverage, current liquidity, historical harmonic mean liquidity and spot-price divergence.
5. Convert the result into Cribb's configured price scale.
6. Submit a price through the Cribb realm when an asset is explicitly enabled.
7. Verify the resulting on-chain oracle state.

The implementation and tests do not establish that this flow is currently running end-to-end.

## 2. Current operational status

- Native GnoSwap TWAP reader: implemented.
- Onyx pool metadata: verified.
- Captured Onyx fixtures: available.
- TWAP and chain-reader tests: passing.
- Full updater test suite: 101/101 passed at the recorded verification point (see section 8).
- Configured assets: all disabled.
- Live price publication: not enabled.
- Continuous scheduled operation: not established.

The updater must remain in shadow/disabled mode unless a deliberate, separately reviewed activation decision is made.

A Railway project and service configuration exist, including a five-minute cron expression. This is configuration evidence only; it does not prove that a live service is deployed, running, funded, signing transactions or publishing valid prices.

## 3. Native Onyx pool

The configured pool is:

`gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:3000`

Verified metadata:

| Field | Value |
|---|---|
| Network | Onyx (`onyx-1`) |
| Token0 | WUGNOT |
| Token0 decimals | 0 |
| Token1 | GNS |
| Token1 decimals | 6 |
| Fee tier | 3000 |

The reader uses the pool's observation data to calculate a time-weighted price. It also checks the pool's current state and metadata, observation freshness and coverage, cumulative values, current liquidity, historical harmonic mean liquidity and spot-price divergence (each is defined precisely in section 3.1).

Captured fixtures include pool state and observation data from Onyx. The recorded fixture capture reached block height `1,754,562`.

Only some observation slots were initialized in that capture. The tests cover circular observation ordering, freshness and coverage boundaries, cumulative arithmetic, consult agreement, decimals, price conversion, current and harmonic mean liquidity, and spot divergence.

The reader performs before-and-after state checks to detect changes during collection (section 3.3). These checks do not prove that every read is atomic or pinned to one block height.

### 3.1 What each on-chain TWAP check means

These checks are separate. Passing one never substitutes for another, and a valid `OracleConsult` result never overrides a failed freshness or coverage check (`checkCoverage` runs first and throws before any consult data is compared).

| Check | Source | Meaning | Config | Reject codes |
|---|---|---|---|---|
| **Observation freshness** | `GetSlot0` cursor + `GetObservationAt` | The newest initialized observation, which must be the cursor slot itself, is no older than `maxNewestAgeSec` (inclusive) and not in the future. | `pool.maxNewestAgeSec` (must be `<= lookbackSec`) | `STALE_NEWEST_OBSERVATION`, `OBSERVATION_IN_FUTURE`, `NEWEST_OBSERVATION_MISSING` |
| **Historical coverage** | initialized observation slots | The oldest initialized observation is at or before `now - lookbackSec`. Uninitialized slots are ignored and `observationCardinalityNext` is never read as history (only `cardinality` slots are read). | `pool.lookbackSec` | `INSUFFICIENT_HISTORY`, `OBSERVATIONS_MISORDERED`, `BAD_OBSERVATION_DATA` |
| **TWAP agreement** | `Observe` vs `OracleConsult` | Mean tick from `Observe` cumulatives equals the tick `OracleConsult` returns. | none | `TWAP_SOURCES_DISAGREE` |
| **Historical harmonic mean liquidity (HML)** | `OracleConsult`, second result | Time-weighted harmonic mean of in-range liquidity over `lookbackSec`. Dominated by the thinnest moments of the window, so one deep moment cannot hide a thin window. | `pool.minHarmonicMeanLiquidity` | `INVALID_HARMONIC_MEAN_LIQUIDITY` (missing, non-BigInt, zero or negative), `INSUFFICIENT_HARMONIC_MEAN_LIQUIDITY` |
| **Current pool liquidity** | `GetLiquidity` | The pool's in-range liquidity right now. Says nothing about the past. | `pool.minPoolLiquidity` | `INSUFFICIENT_POOL_LIQUIDITY` |
| **Spot/TWAP divergence** | `GetSlot0` tick vs mean tick | Spot tick is within `maxSpotDivergenceTicks` of the TWAP tick (1 tick = 0.01%). | `pool.maxSpotDivergenceTicks` | `TWAP_SPOT_DIVERGENCE` |

**Freshness means a recent tick-change observation, not a recent trade.** GnoSwap confirmed that observation timestamps reflect tick changes, not necessarily trades, and that `OracleConsult` has no staleness flag: when the tick has not changed it extends the last observation with the current tick and still returns a valid-looking TWAP. If the newest observation is older than the window, the returned TWAP is only the last tick carried forward. The updater therefore requires a newest observation no older than `maxNewestAgeSec`, which can never exceed `lookbackSec`. Consequently a pool whose tick has not moved recently is rejected even if it is being traded inside one tick. That is intentional; the freshness rule is not relaxed to let quiet pools pass, and a stale-but-consistent consult result is rejected (covered by tests).

**Units of the two liquidity figures.** Both are raw GnoSwap pool liquidity `L` (decimal integer strings with no scaling applied), not token amounts, TVL or USD. They are different quantities. Evidence from the captured Onyx fixtures: `secondsAgo * 2^128 / (secondsPerLiquidityCumulativeX128[now] - [secondsAgo ago])`, computed from the `Observe` fixture, reproduces the `OracleConsult` value `20023203921` exactly, and equals the `GetLiquidity` fixture value only because liquidity was constant across that window (asserted in `chain-twap.test.mjs`). This identity is documentation of the unit, not a runtime check: it would use the same pool data and the two queries can be served at different blocks. Pick `minHarmonicMeanLiquidity` and `minPoolLiquidity` separately from observed data for the specific pool; do not copy one into the other, and the two floors are expected to differ. Neither is populated in this repository.

**Result and log field names.** `evaluateTwap` returns `currentLiquidity` and `harmonicMeanLiquidity` (decimal strings). Dry-run and submission logs carry `currentLiquidityRaw` and `harmonicMeanLiquidityRaw`. The earlier ambiguous `liquidity` / `liquidityRaw` fields are no longer emitted for on-chain TWAP assets (API-priced assets keep `liquidityRaw`).

**Implied pool age.** Because coverage requires an initialized observation at or before `now - lookbackSec`, a pool that passes has existed for at least `lookbackSec`. That is a floor on age, not a configurable minimum-age filter; a pool older than that is not distinguished from a much older one.

### 3.2 Pool-quality checks that remain deferred

GnoSwap suggests also considering independent price comparison, TVL, two-sided liquidity balance and pool age. They are **not implemented**, deliberately:

- **Independent price comparison: deferred.** `Observe`, `OracleConsult` and the spot tick all come from the same pool observation history, so agreement between them is not independent validation (`TWAP_SOURCES_DISAGREE` catches a wrong query or arithmetic, not bad market data). The only other price source in this repository is the GnoSwap API, which is an off-chain indexer value, is refused for `gnoland-1`, and has no documented contract. No independent feed is wired and no external API dependency has been added for this.
- **TVL: deferred.** Raw liquidity `L` cannot be turned into TVL without verified reserve getters and price semantics for the pool, which are not in this codebase or its fixtures. HML and current liquidity must not be read as, or labelled, TVL.
- **Two-sided liquidity balance: deferred.** It needs the pool's token0/token1 balances (or in-range amounts) through a getter whose semantics have been verified on the target network. None is used today.
- **Minimum pool age: partially implied** by the coverage rule above; no separate setting.

Enabling an asset therefore still requires the human independent-price review listed in section 9.

### 3.3 Snapshot consistency

`poolSnapshot` performs about `cardinality + 10` sequential `abci_query` reads. Tendermint `abci_query` can take a height, but this reader does not pin one, and whether the node serves `vm/qeval` at a pinned historical height has not been verified here, so each query is served against whatever block is latest when it arrives. **The snapshot is not atomic and must not be described as such.**

Detection that exists, all fail closed with `POOL_CHANGED_DURING_READ` or `POOL_LOCKED`:

- `GetSlot0` is read before and after; tick, lock state, observation index, cardinality and cardinalityNext must be identical.
- `GetLiquidity` (current liquidity) is read before and after and must be identical.

What this does not protect against:

- A change that leaves tick, index, cardinality and current liquidity identical, for example a liquidity change that is later reversed.
- The `Observe` and `OracleConsult` queries being served at different blocks. The extrapolated cumulatives move with block time, so a boundary case may produce a spurious `TWAP_SOURCES_DISAGREE`. That fails closed and a later run retries; it is not a silent acceptance.
- Chain-time skew: `nowSec` is the block time read at the start of the asset's run, while pool queries may be served at later blocks. A newer observation can then appear to be in the future (`OBSERVATION_IN_FUTURE`, fail closed) and freshness is measured against the earlier clock.
- Harmonic mean liquidity is deliberately **not** re-compared after the fact: it drifts naturally with block time and an equality check would reject healthy pools.

A reliable stronger approach would be a height-pinned query path. That needs a live verification of node behaviour and is recorded as a limitation, not implemented.

## 4. Price representation

The pool is WUGNOT/GNS, with WUGNOT as token0 and GNS as token1.

The updater converts the TWAP into the GNOT-denominated GNS price expected by Cribb, using the configured `1e6` price scale.

Token decimals must be respected during conversion. WUGNOT uses zero decimals and GNS uses six decimals. Do not interpret raw token units as human-readable token quantities without applying the relevant decimals.

A successful calculation is not sufficient reason to publish. Pool identity, observation freshness and coverage, current and harmonic mean liquidity, divergence, market configuration and oracle acceptance must all pass.

## 5. Asset activation

Configured assets are held in `assets.json`.

At the current recorded state, all assets are disabled. Disabled assets must not submit transactions.

Before enabling any asset, independently verify:

- Exact Onyx collateral token path and canonical registry key.
- Token decimals and token ordering.
- Exact GnoSwap pool path and fee tier.
- Observation coverage and usable TWAP window.
- Current-liquidity, harmonic-mean-liquidity, freshness and spot-divergence limits (`pool.minPoolLiquidity`, `pool.minHarmonicMeanLiquidity`, `pool.maxNewestAgeSec`, `pool.maxSpotDivergenceTicks`), each chosen by a human from observed data. None is defaulted and none has a production value in this repository.
- Cribb market ID and market configuration.
- Reporter registration and quorum requirements.
- Signer address, available funds and transaction fee assumptions.
- Correct price scale and expected price direction.
- On-chain post-submission oracle state.

Do not enable an asset based solely on a captured fixture or an old API response.

## 6. On-chain oracle relationship

Cribb's on-chain oracle accepts reports from registered reporters and applies its quorum, aggregation, freshness and circuit-breaker rules.

The updater's ability to calculate a TWAP does not guarantee that the Cribb realm will accept it. The reporter must be registered, the configured market must exist, and the submitted report must satisfy the on-chain rules.

Market 2 (GNS) currently exists on Onyx but has no submitted oracle price. No live updater publication is established.

## 7. Configuration and secrets

Do not commit private keys, signer secrets, seed phrases or production credentials.

Keep credentials in the deployment platform's secret manager or environment configuration. Validate the signer address against the reporter registered on-chain before any authorized publication.

The updater must fail closed when configuration is missing, an asset is disabled, pool metadata does not match, observations are invalid, or safety checks fail.

Never use a fallback price or silently substitute a different pool.

## 8. Verification

Run tests from the `updater` directory:

```cmd
npm test
```

The recorded verification at the time of this document:

- Updater suite: 101/101 passed (`npm test`, Node `--test`, no network access).
- Native TWAP chain-reader tests (`chain-twap.test.mjs`): 17/17 passed.
- Pure TWAP logic tests (`twap.test.mjs`): 27/27 passed.
- Captured fixtures are used for deterministic parser and calculation tests.

Passing local tests does not prove live RPC reliability, transaction inclusion, reporter authorization, correct on-chain aggregation or continuous operation.

## 9. Operational safeguards

Before any live activation:

1. Review the complete current asset configuration.
2. Confirm that every enabled asset maps to the intended market and pool.
3. Confirm reporter registration and quorum on-chain.
4. Run shadow checks against current Onyx state.
5. Verify the price against an independent reference.
6. Confirm signer and fee funding.
7. Obtain explicit approval before enabling publication.
8. Monitor the submitted transaction and verify the resulting oracle state.
9. Have a documented pause and rollback procedure.

No automated publication should be represented as operational until a successful end-to-end run has been independently verified.

## 10. Gno Mainnet (`gnoland-1`) and Onyx (`onyx-1`)

The updater accepts three chain ids: `onyx-1`, `gnoland-1` and `dev` (local). **Accepting `gnoland-1` does not make the mainnet updater operational.** Nothing is enabled, the mainnet realm was awaiting package approval when this was written, no mainnet market is known to exist, and every mainnet fact below has to be established by a human on `gnoland-1` itself.

**Separate configuration per network.** `onyx-1`/`dev` read `assets.json` (unchanged, `onyxVerification`). `gnoland-1` reads its own `assets.mainnet.json`. A file declares its `network`; a file for the wrong network is a configuration error, so an Onyx file can never run against mainnet and a mainnet file can never run against Onyx. Token keys, market ids, decimals and verification records are never shared between the two files; an `onyxVerification` on a mainnet asset (or a `mainnetVerification` on an Onyx asset) is rejected.

**Mainnet asset rules** (all enforced by `loadConfig`, all fail closed):

- `source` must be `onchain-twap`. GnoSwap API prices are not accepted for mainnet submissions, whatever else is set.
- `network` must be `gnoland-1`, and `mainnetVerification` must match the asset and this process: `chainId`, `tokenKey`, `decimals`, `marketId`, `marketCollateralMatches: true`, `intendedAsset`, `checkedBy`, `checkedAt`, `realm` (must equal `REALM` and the file's `realm`), `poolRealm` (must equal the pool realm this updater reads, `gno.land/r/gnoswap/pool`; a human must confirm that path on gnoland-1) and `reporter` (must equal `MAINNET_REPORTER_ADDRESS`).
- Every TWAP threshold, including both liquidity floors (`minPoolLiquidity` for current liquidity and `minHarmonicMeanLiquidity` for historical harmonic mean liquidity), and its written policy is required, exactly as on Onyx. No check is relaxed for mainnet.

**Reporter and signer are network-specific.** `gnoland-1` reads only `MAINNET_REPORTER_ADDRESS` and `MAINNET_REPORTER_MNEMONIC`. `onyx-1`/`dev` read only `REPORTER_ADDRESS` and `REPORTER_MNEMONIC`. A key configured for one network is never picked up by the other. Reporter authorization is still checked against the chain on every run (`REPORTER_NOT_AUTHORIZED`), together with quorum, freshness, jump limits and market identity.

**Chain identity.** Before reading any market state or signing, `run()` asks the RPC for its chain id and aborts with `WRONG_CHAIN` unless it equals `CHAIN_ID`.

**Signing is off by default, twice.** `DRY_RUN` is on unless it is exactly `false`. On `gnoland-1`, `DRY_RUN=false` is not enough: `MAINNET_SIGNING_AUTHORIZATION` must be set to the exact phrase `authorize-mainnet-signing:gnoland-1:<MAINNET_REPORTER_ADDRESS>:<REALM>`, which names the reporter and the realm, so an authorization for one reporter or realm cannot authorize another. The same rule is checked in three places: configuration load, signer construction, and immediately before each `SubmitPrice`. `ACCEPT_MAINNET_REFERENCE` is a separate, Onyx-only acknowledgement that testnet markets may be priced from mainnet reference data; it is never consulted for mainnet authorization.

**Never automatic.** No code path sets `enabled: true`, changes `DRY_RUN`, writes the authorization variable, enables the Railway cron, or changes Railway variables. Those are operator actions.

