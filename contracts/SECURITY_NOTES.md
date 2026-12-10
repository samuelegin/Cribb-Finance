# Cribb Finance — Security Notes

> **TESTNET ONLY. UNAUDITED. NOT PRODUCTION READY. NOT SAFE FOR REAL FUNDS.**
>
> Cribb Finance is deployed on Gno.land Onyx testnet. Deployment and successful testnet interactions do not establish financial safety. Do not use this software with real funds or deploy it to mainnet.

## 1. Current security status

This document describes the current implementation and known risks as of 10 December 2026. Historical development and audit findings are retained in the project history, not treated as current implementation status.

| Area | Current status |
|---|---|
| GRC20 collateral adapter | Implemented and deployed. Onyx registry and token integration have been verified. |
| Collateral registry | Onyx `gno.land/r/nt/grc20reg/v0` verified. |
| Collateral markets | WUGNOT Market 1 and GNS Market 2 exist on Onyx. |
| Oracle | Reporter-based on-chain oracle remains the active price mechanism. |
| Native GnoSwap TWAP reader | Implemented and tested against captured Onyx fixtures; live pool metadata verified. |
| Automated oracle publication | Not enabled or operational. All updater assets remain disabled. No live TWAP publication is established. |
| Phase 1 debt-free withdrawal fix | Implemented and tested locally, **not deployed**. Onyx still runs the previous contract code. |
| Transaction rollback | Whole-transaction rollback for failed external token calls has not been proven by the local test VM. |
| Audit | No independent security audit completed. |

### Current Onyx market observations

- **Market 1 — WUGNOT:** paused. A price exists, but the latest known price was stale. The market had 1 ugnot of cash, 1 unit supplied, and zero borrow and reserves.
- **Market 2 — GNS:** created at block height `1,756,147`. Collateral key `gno.land/r/gnoswap/gns.GNS`, decimals 6. The market was unpaused, but `oracle.hasPrice` was false. No price had been submitted.

A created or unpaused market is not necessarily usable. Borrowing and other price-dependent operations require a usable oracle price and must satisfy the contract's risk checks.

## 2. Oracle threat model

The active on-chain oracle is reporter-based. It is a trust mechanism, not a trustless price feed.

Known risks:

- **Reporter compromise or collusion:** whoever controls a sufficient quorum can control the accepted aggregate price.
- **First-price risk:** the first accepted price has no prior baseline. An absurd initial price can be accepted.
- **Price walking:** accepted updates can move within the configured maximum jump band. Repeated in-band updates can move the price substantially over time.
- **Thin-quorum denial of service:** with a small quorum, one dishonest reporter can influence the result or trip the circuit breaker.
- **Staleness:** if a fresh reporter quorum is unavailable within the configured age limit, the price becomes unusable.
- **Circuit-breaker recovery:** recovery requires an administrator action after the required reporter conditions are met. A compromised administrator or reporter set can undermine recovery.
- **Liquidation risk:** an unusable price can block borrowing, collateral withdrawals and liquidations. Bad debt can accumulate while price-dependent actions are unavailable.

The median reduces the influence of a minority of dishonest reporters only when the quorum and honest-reporter assumptions hold. It does not make the reporter set trustworthy.

The code permits market creators to choose a quorum from the supported range. A quorum of one is possible. Users must inspect each market's quorum and reporter configuration rather than assume that every market has robust oracle security.

### Native GnoSwap TWAP work

The updater contains a native Onyx GnoSwap pool TWAP reader. Its current verified work includes:

- Reading and validating the configured pool's token metadata and fee tier.
- Reading pool observations and calculating TWAP data.
- Checking observation coverage, cumulative values, token decimals, price conversion, liquidity and spot-price divergence.
- Testing the reader and calculations against captured Onyx fixtures.

The verified pool is:

`gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:3000`

The pool metadata identifies WUGNOT as token0 (0 decimals), GNS as token1 (6 decimals), and fee tier 3000.

**This does not mean the TWAP updater is publishing prices to Cribb.** All configured updater assets remain disabled. No operational automated publication, continuous freshness, or successful end-to-end oracle update is claimed. Market 2 still has no oracle price.

The reader's point-in-time checks also do not prove that all observations are collected atomically at one pinned block height.

## 3. GRC20 collateral and token risks

Cribb uses the GRC20 registry adapter to resolve registered collateral tokens and perform collateral transfers.

The Onyx registry integration has been verified. The canonical GNS token key is:

`gno.land/r/gnoswap/gns.GNS.0000000`

The Cribb market uses the registry lookup key:

`gno.land/r/gnoswap/gns.GNS`

The GNS market uses 6 decimals.

### Implemented protections

- Token identity is resolved through the GRC20 registry.
- Token decimals are checked at market creation and during use.
- Amount conversions are range-checked against the supported integer representation.
- Incoming collateral deposits use balance-delta checks to reject unexpected transfer amounts.
- The engine checks that the realm's actual token balance covers accounted collateral before relevant operations.
- A market's collateral is isolated from other markets' accounting.
- The spender for `TransferFrom` is the Cribb realm address.
- Deposit operations pull collateral from the caller; approval to Cribb does not authorize it to spend another user's balance.

### Remaining token risks

- **Permissionless collateral selection:** any eligible registered GRC20 can be selected. Registry membership is not a security endorsement.
- **Issuer control:** a token issuer may have the ability to mint, burn, freeze, blacklist or upgrade its token.
- **Rebases and balance changes:** a token that changes balances outside Cribb operations can cause the market's actual balance to fall below accounted collateral. Relevant operations then fail with an insolvency error.
- **Fee-on-transfer or unusual token behaviour:** exact-delta checks reject unexpected transfer amounts, but unusual external token behaviour remains a risk.
- **Cross-realm calls and hooks:** malicious token behaviour may interact with other realms in ways not fully modelled by the local test environment.
- **Token upgrades:** a token's behaviour may change after a market is created.

Market isolation limits cross-market accounting contagion; it does not make a malicious collateral token safe.

## 4. External calls, rollback and reentrancy

Token transfers are external realm calls. The engine uses state checks, a reentrancy lock and snapshot/restore logic around sensitive operations.

Important limitations:

- Failed registry/token calls can panic.
- The implementation relies on the chain reverting the entire transaction when such a panic occurs.
- The local unit-test VM does not reproduce whole-chain rollback of another realm's state after a caught panic.
- A failed external transfer after internal state changes therefore depends on actual chain transaction semantics for complete safety.
- A reentrancy lock protects the engine's guarded operations, but does not prove safety against every possible cross-realm interaction.
- Native bank transfer failures also rely on the chain's panic and transaction semantics.

**On-chain rollback behaviour remains an integration-security item, not a proven property of the local test suite.**

## 5. Administrator and reporter trust

The administrator can:

- Add and remove oracle reporters.
- Pause and unpause markets.
- Trigger oracle recovery.
- Transfer the administrator role through the two-step handover.

The administrator has no implemented function to withdraw user funds or directly rewrite positions, debt, collateral or accounting.

However, the administrator can still materially affect users by pausing markets, changing the reporter set or recovering a tripped oracle. A compromised administrator key has no on-chain recovery mechanism in this milestone.

Reporter keys are also trust-critical. There is no timelock or multisig requirement.

## 6. Lending, liquidation and bad-debt risks

- A position's safety depends on the collateral token and the validity and freshness of its oracle price.
- An oracle outage can prevent price-dependent actions, including liquidation.
- A position with non-zero but worthless collateral may be impossible to liquidate under the dust and minimum-collateral rules.
- Bad debt is absorbed by reserves first and then by lender accounting, according to the engine's rules.
- There is no insurance fund or external bad-debt recovery mechanism.
- Reserves cannot be withdrawn in this milestone.
- Permissionless market creation allows unusual but valid risk configurations. Users must inspect each market's parameters.

### Debt-free collateral withdrawal fix

The local source contains a Phase 1 fix allowing a debt-free position to withdraw collateral even when the market is paused or its oracle price is unusable. Positions with debt remain subject to the existing pause, price and health-factor checks.

The fix has five new funds-safety tests and the local realm suite passes 65 tests. Mutation checks also caught the targeted regressions.

**The fix has not been deployed to Onyx.** The live realm still runs the previous contract code. Do not assume the deployed realm has this improved debt-free exit behaviour until a verified deployment is recorded.

## 7. Accounting and implementation limits

- Core accounting uses `uint64` values and has finite amount limits.
- Collateral token amounts are represented using the configured decimals and supported integer range.
- Virtual shares mitigate donation-based share inflation but do not eliminate every extreme-value scenario.
- Raw token transfers directly to the realm are not automatically accounted as user deposits.
- Market count is not bounded by pagination in this milestone.
- Rendering iterates over markets; gas use has not been comprehensively measured.
- Oracle reporter loops are bounded by the configured reporter limit, but gas costs still require measurement.
- No pagination, comprehensive event system, reserve withdrawal, repay-on-behalf or protocol fee sink is implemented.

## 8. Verification evidence and limits

The following local verification results are recorded for the current source:

| Check | Result |
|---|---:|
| Pure Gno tests | 32 PASS |
| Realm Gno tests | 65 PASS |
| Stage B mutation checks | 16/16 caught |
| Additional hand-made Phase 1 mutants | 2/2 caught |
| Updater tests | 65/65 passed |
| Native TWAP chain tests | 11/11 passed |
| `git diff --check` | Clean at the recorded verification point |

These results establish local test outcomes only. They do not establish:

- Independent audit approval.
- Safety of real funds.
- Complete rollback semantics for external token calls.
- Continuous or reliable TWAP operation.
- Successful automated oracle publication.
- Safety of every registered collateral token.
- Deployment of the local Phase 1 fix.

For the current build and verification commands, see `BUILD_STATUS.md` and `VERIFY_WINDOWS.md`. For the oracle updater's implementation and operational status, see `../updater/README.md`.

## 9. Security posture

Cribb Finance remains an unaudited testnet lending protocol. The deployed contracts, collateral-token assumptions, reporter-based oracle, liquidation design and external-call rollback assumptions all carry material risk.

Do not deposit funds that cannot be lost. Do not represent the native TWAP reader as a live price feed while publication remains disabled. Do not represent local contract fixes as deployed until their on-chain deployment has been independently verified.