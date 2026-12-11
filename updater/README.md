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

## 10. Safety statement

This updater is experimental infrastructure for a testnet lending protocol. It is not an independently audited oracle, does not guarantee market-price accuracy and is not currently established as a live publishing service.

Do not use it to support real-funds lending or represent its current test results as proof of production reliability.