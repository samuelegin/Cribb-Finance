# Cribb Finance — Oracle Updater

> **Demo note:** the demo deployment uses `../controlled-oracle/` instead. This updater is kept unchanged and is not scheduled.

> **Status:** Native Onyx GnoSwap TWAP reader implemented and tested. Automated price publication is disabled. This is not an operational production oracle service.

## 1. Purpose

The updater is an off-chain service intended to read a GnoSwap pool's time-weighted average price (TWAP), validate the observation and market conditions, and submit an accepted price to the Cribb realm.

The intended flow is:

1. Read the configured Onyx GnoSwap pool.
2. Validate pool identity, token ordering and fee tier.
3. Read and validate observations and TWAP data.
4. Check liquidity and spot-price divergence.
5. Convert the result into Cribb's configured price scale.
6. Submit a price through the Cribb realm when an asset is explicitly enabled.
7. Verify the resulting on-chain oracle state.

The implementation and tests do not establish that this flow is currently running end-to-end.

## 2. Current operational status

- Native GnoSwap TWAP reader: implemented.
- Onyx pool metadata: verified.
- Captured Onyx fixtures: available.
- TWAP and chain-reader tests: passing.
- Full updater test suite: 65/65 passed at the recorded verification point.
- Configured assets: all disabled.
- Live price publication: not enabled.
- Continuous scheduled operation: not established.
- Production readiness: not established.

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

The reader uses the pool's observation data to calculate a time-weighted price. It also checks the pool's current state and metadata, observation coverage, cumulative values, liquidity and spot-price divergence.

Captured fixtures include pool state and observation data from Onyx. The recorded fixture capture reached block height `1,754,562`.

Only some observation slots were initialized in that capture. The tests cover circular observation ordering, coverage, cumulative arithmetic, consult agreement, decimals, price conversion, liquidity and spot divergence.

The reader performs before-and-after state checks to detect changes during collection. These checks do not prove that every read is atomic or pinned to one block height.

## 4. Price representation

The pool is WUGNOT/GNS, with WUGNOT as token0 and GNS as token1.

The updater converts the TWAP into the GNOT-denominated GNS price expected by Cribb, using the configured `1e6` price scale.

Token decimals must be respected during conversion. WUGNOT uses zero decimals and GNS uses six decimals. Do not interpret raw token units as human-readable token quantities without applying the relevant decimals.

A successful calculation is not sufficient reason to publish. Pool identity, observation coverage, liquidity, divergence, market configuration and oracle acceptance must all pass.

## 5. Asset activation

Configured assets are held in `assets.json`.

At the current recorded state, all assets are disabled. Disabled assets must not submit transactions.

Before enabling any asset, independently verify:

- Exact Onyx collateral token path and canonical registry key.
- Token decimals and token ordering.
- Exact GnoSwap pool path and fee tier.
- Observation coverage and usable TWAP window.
- Liquidity and spot-divergence limits.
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

- Updater suite: 65/65 passed.
- Native TWAP chain-reader tests: 11/11 passed.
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
- Every TWAP threshold and its written policy is required, exactly as on Onyx. No check is relaxed for mainnet.

**Reporter and signer are network-specific.** `gnoland-1` reads only `MAINNET_REPORTER_ADDRESS` and `MAINNET_REPORTER_MNEMONIC`. `onyx-1`/`dev` read only `REPORTER_ADDRESS` and `REPORTER_MNEMONIC`. A key configured for one network is never picked up by the other. Reporter authorization is still checked against the chain on every run (`REPORTER_NOT_AUTHORIZED`), together with quorum, freshness, jump limits and market identity.

**Chain identity.** Before reading any market state or signing, `run()` asks the RPC for its chain id and aborts with `WRONG_CHAIN` unless it equals `CHAIN_ID`.

**Signing is off by default, twice.** `DRY_RUN` is on unless it is exactly `false`. On `gnoland-1`, `DRY_RUN=false` is not enough: `MAINNET_SIGNING_AUTHORIZATION` must be set to the exact phrase `authorize-mainnet-signing:gnoland-1:<MAINNET_REPORTER_ADDRESS>:<REALM>`, which names the reporter and the realm, so an authorization for one reporter or realm cannot authorize another. The same rule is checked in three places: configuration load, signer construction, and immediately before each `SubmitPrice`. `ACCEPT_MAINNET_REFERENCE` is a separate, Onyx-only acknowledgement that testnet markets may be priced from mainnet reference data; it is never consulted for mainnet authorization.

**Never automatic.** No code path sets `enabled: true`, changes `DRY_RUN`, writes the authorization variable, enables the Railway cron, or changes Railway variables. Those are operator actions.

## 11. Safety statement

This updater is experimental infrastructure for a testnet lending protocol. It is not an independently audited oracle, does not guarantee market-price accuracy and is not currently established as a live publishing service.

Do not use it to support real-funds lending or represent its current test results as proof of production reliability.