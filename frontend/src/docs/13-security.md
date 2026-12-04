# 13 — Security

## 13.1 Security Overview

Security is a core requirement for any lending protocol that manages collateral, liquidity, and debt.

Cribb Finance is designed around isolated lending markets, explicit risk parameters, oracle-based collateral valuation, and controlled state transitions.

These mechanisms are intended to reduce risk, but they do not eliminate smart contract vulnerabilities, economic attacks, oracle failures, or other sources of loss.

Cribb is experimental software targeting the Gno.land Onyx testnet. It has not undergone an independent security audit. The repository's own security notes (`contracts/SECURITY_NOTES.md`) are the detailed reference for the points summarised here.

## 13.2 Current Security Status

The protocol has undergone internal development testing, including:

- Pure package tests
- Persistent realm tests
- Mutation testing
- Static verification
- Frontend tests
- Production build verification
- Core lending lifecycle testing on Onyx testnet, as reported by the project owner

Reported development results include 32 passing pure package tests, 60 passing realm tests, and 16 out of 16 mutations detected. The Gno results were produced with Gno v1.8.0.

Not yet verified on a live node: the deployed GRC20 registry's path and API on Onyx, on-chain rollback of token movements after a failed call, the `vm/qeval` output format, and Adena transaction flows. See Testing and Verification for the exact scope.

These results demonstrate testing effort, not security certification. They do not establish that the protocol is free from exploitable vulnerabilities.

### Protections implemented in the code

The following defences exist and are covered by tests or scripted mutations. They reduce specific risks; they are not a guarantee.

- **Exact balance checks.** Incoming and outgoing token transfers are checked by balance change, which rejects fee-on-transfer behaviour and burns within a call. The realm's token balance must cover accounted collateral before payouts.
- **Payable entry points.** `Supply`, `Repay` and `Liquidate` require a direct user call, so an intermediary realm cannot spend coins attached to someone else's transaction.
- **Reentrancy lock.** A lock rejects reentrant engine calls during token transfers. It does not cover reentry into other realms' state.
- **Market isolation.** Each market has its own liquidity, collateral and accounting.
- **Admin limits.** The administrator has no code path to withdraw funds or change positions, debt, supply, collateral token, risk configuration or accounting.
- **Fail-closed token resolution.** A missing token resolver makes token operations fail rather than proceed.
- **Read-only views.** Views copy state and do not modify it.

## 13.3 Known Limitations

Cribb remains under active development.

Important limitations include:

- No independent smart contract audit has been completed.
- Liquidation behavior requires further dedicated verification.
- Oracle availability and reporter trust remain security assumptions.
- The administrator and reporter keys are single points of trust, with no timelock or multisig.
- External GRC20 assets may have unexpected behavior or implementation risks, and any registered token can be used as collateral.
- Failed token calls panic, so safety depends on the chain rolling back the whole transaction. This was not verified on a node.
- Gas use has not been measured. Oracle loops, the 192-bit division and market listing are unbounded or large.
- Amounts are `uint64`: a market's supply is capped near 1.8e13 ugnot, and 18-decimal collateral is capped near 18.4 tokens per position.
- Reserves cannot be withdrawn, and there is no protocol fee sink, repay-on-behalf, pagination or event emission.
- Frontend and wallet transaction flows require continued compatibility testing.
- Economic and adversarial scenarios require broader testing.

Users and integrators should treat the current deployment as experimental.

## 13.4 Oracle Trust Assumptions

Cribb relies on reported collateral prices to evaluate borrowing capacity and position health.

The security of this mechanism depends on factors including:

- Reporter authorization and key security
- Accuracy of submitted prices
- Price freshness
- Oracle quorum configuration
- Resistance to manipulation and coordinated reporting
- Correct handling of unavailable or stale prices

A compromised reporter, insufficient quorum, manipulated price, or failure to reject stale data could result in incorrect collateral valuations.

The oracle system should therefore be treated as a critical security dependency. Its design was reviewed and tested but deliberately not redesigned, and improvements are deferred until after testnet testing. Specific open risks:

- **Trust is reporter honesty.** A quorum of reporters is not a trustworthy price source by itself. Collusion, compromise, a manipulable source or thin liquidity in the underlying market can all produce a valid-looking wrong price.
- **Quorum is chosen per market.** The market creator sets it between 1 and 32, and the administrator chooses the reporters. A median defeats a minority of bad reporters only if quorum is at least 3 and honest reporters are the majority. Operating with a quorum of at least 3 and at least 5 reporters is recommended but not enforced.
- **The first price has no baseline.** An absurd first price is accepted. The market is then recoverable only through a sane quorum tripping the circuit breaker plus the administrator's `RecoverOracle`.
- **Prices can be walked.** Each accepted update may move the price by up to `MaxPriceJumpBps`, and updates are allowed every block, so colluding reporters can move the price arbitrarily fast.
- **A thin quorum can cause denial of service.** With two fresh reporters and a quorum of two, one liar can trip the breaker. This blocks borrowing, collateral withdrawals and liquidations. It is a denial of service, not theft.
- **The breaker also blocks liquidations.** A genuine crash larger than the allowed band trips the breaker, and bad debt can accumulate until the administrator recovers the oracle. Recovery uses the reporters' own median, so whoever controls a quorum controls recovery.
- **Freshness is the reporters' job.** Reporters must keep submitting within `MaxPriceAgeBlocks`, or price-dependent operations are blocked.
- **No on-chain price source is integrated.** No verified source was available.

### Administrator trust

The administrator can add and remove reporters, pause and unpause, trigger oracle recovery, and hand the role to another address in two steps. The initial administrator is the namespace owner address hard-coded in the realm.

The administrator cannot withdraw funds or alter positions, debt, supply, collateral or accounting, because no code path exists for that. Administrator actions can still harm users indirectly: removing reporters or pausing blocks borrowing and collateral exits, and a captured reporter set can mis-price a market. Loss or compromise of the administrator key has no on-chain remedy.

## 13.5 Liquidation Verification Status

Liquidation is an essential risk-management mechanism for lending markets.

Existing tests cover partial liquidation, the dust rule, rejection of healthy positions, insufficient collateral, the liquidation bounds invariant, liquidation through the entry points, and liquidation against a real GRC20 token. This is meaningful coverage, but not enough to consider liquidation sufficiently verified for production use.

Verification should still cover:

- Eligibility of undercollateralized positions across a wider range of states
- Liquidation incentives and bonuses under extreme parameters
- Minimum output and repayment constraints
- Rounding and precision behavior at boundaries
- Oracle failures and stale prices during liquidation
- Repeated or competing liquidation attempts
- Residual debt and potential bad debt

Known limitations in the current design:

- No view computes the collateral a liquidator would seize, so the frontend sends `minCollateralOut` as 0 and asks the user to acknowledge this.
- A position holding non-zero but worthless collateral, where the value rounds to zero, cannot be liquidated. Its debt stays on the books until the borrower acts.
- Bad debt is recognised only when a liquidation exhausts collateral. Reserves absorb it first and the remainder is written down across suppliers. Losses are permanent, and there is no insurance or recovery mechanism.
- An open oracle circuit breaker blocks liquidations.

Until these scenarios have been thoroughly tested and independently reviewed, liquidation should be considered an area of ongoing development.

## 13.6 External Token Integration Risks

Cribb uses GRC20 collateral assets. External token contracts introduce risks beyond Cribb's own implementation.

Potential risks include:

- Incorrect or inconsistent token metadata
- Unexpected transfer behavior
- Non-standard token implementations
- Malicious token contracts
- Changes in token behavior after market creation
- Insufficient market liquidity for collateral liquidation

Specific properties of the current design:

- **Token choice is permissionless.** Any GRC20 registered in the registry can be used as collateral. There is no allowlist, and registry membership is not a statement of trust.
- **The token's author holds the controls.** A token's own realm can mint, burn, freeze, pause or upgrade. Cribb cannot defend against tokens that rebase between calls, can be paused or blacklisted by an owner, or are admin-mintable.
- **A tampered balance halts the market.** If a token issuer burns or moves the realm's balance, the market stops with a collateral-insolvent error rather than misaccounting. It cannot restore solvency.
- **Isolation contains the damage.** The effect is limited to the market that uses that token.
- **Errors are generic.** Token transfer failures surface to users as a general transfer-failed error.
- **The registry is unverified on Onyx.** The adapter was written against the registry in Gno v1.8.0, and the deployed registry's path and API must be confirmed.
- **The token call convention is assumed.** The app approves and reads balances using `Approve(spender, amount)` and `BalanceOf(owner)` on the token realm. Not every GRC20 realm names these the same way.
- **Users approve the realm address.** The spender is the Cribb realm address, and a deposit only pulls from the caller. Users should approve only what they intend to deposit.

Token registration or eligibility should not be interpreted as a guarantee that an asset is safe, liquid, or economically reliable.

Market creators and users should independently assess the assets they interact with.

## 13.7 Responsible Vulnerability Disclosure

Security researchers and developers who identify potential vulnerabilities should report them responsibly.

Reports should include:

- A clear description of the suspected vulnerability
- The affected contract, function, or application component
- Reproduction steps where possible
- The potential impact
- Relevant transaction hashes, logs, or test cases

Avoid publicly disclosing exploitable details before the issue has been assessed and an appropriate response coordinated.

**Contact:** Cribb does not yet publish a dedicated security mailbox. Reach the maintainers through the project repository at [github.com/samuelegin/Cribb-Finance](https://github.com/samuelegin/Cribb-Finance). Use private vulnerability reporting if it is enabled there, and do not post exploitable details in public issues.

## 13.8 Security Review Checklist

Before considering a production deployment, the following areas should be reviewed:

- [ ] Access control and privileged operations, including administrator and reporter key management
- [ ] Market creation and configuration validation
- [ ] Supply, withdrawal, borrowing, and repayment accounting
- [ ] Payable entry points and attached-coin handling
- [ ] Collateral valuation and LTV enforcement
- [ ] Liquidation eligibility and execution
- [ ] Bad-debt recognition and loss allocation
- [ ] Interest accrual and reserve accounting
- [ ] Oracle permissions, quorum, freshness, and failure handling
- [ ] Rounding, precision, and integer-boundary behavior
- [ ] External GRC20 token interactions and chain-level rollback
- [ ] Market isolation and cross-market state boundaries
- [ ] Gas consumption of unbounded loops
- [ ] Frontend transaction construction and wallet integration
- [ ] Adversarial and economic attack scenarios

## 13.9 Audit Roadmap

An independent security review is planned as part of Cribb's progression toward production readiness.

The intended process includes:

1. Stabilizing core protocol functionality.
2. Expanding unit, realm, integration, and adversarial tests.
3. Completing dedicated liquidation and oracle verification.
4. Preparing technical documentation and security assumptions.
5. Commissioning an independent audit.
6. Addressing identified issues and validating fixes.
7. Conducting additional review before any mainnet deployment.

An audit is planned, not completed.

## 13.10 Mainnet Readiness Requirements

Cribb should not be considered ready for mainnet deployment until critical security and operational requirements have been addressed.

These include:

- Independent smart contract audit
- Verified liquidation and bad-debt handling
- Robust oracle failure and manipulation protections, including a decision on a verified price source
- Comprehensive external token integration testing and a decision on a token allowlist
- Verified on-chain rollback of failed token calls
- Adversarial and economic security testing
- Measured gas costs
- Verified access control, with a multisig or timelock for administration and a key-loss plan
- Reliable deployment and monitoring processes
- Documented incident response procedures
- Resolution of critical and high-severity findings

Mainnet readiness requires more than successful compilation or testnet transactions.

## 13.11 Security Disclaimer

Cribb Finance is experimental software targeting Gno.land Onyx testnet.

The protocol has not been independently audited and may contain vulnerabilities, implementation defects, or economic weaknesses.

Do not deposit assets of real-world value or rely on the current deployment for financial activity.

---

**Related documentation:** Protocol Architecture · Oracle System · Risk Framework · Testing and Verification · Deployment and Operations
