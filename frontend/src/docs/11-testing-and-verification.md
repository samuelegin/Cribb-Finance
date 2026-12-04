# 11 — Testing and Verification

## 11.1 Testing Philosophy

Cribb Finance uses a layered testing approach to verify protocol logic, persistent realm operations, frontend behaviour, and deployment readiness.

The objective is to catch errors at different levels of the application before they affect users interacting with the protocol.

Testing is organized around several areas:

- Pure package logic.
- Persistent realm operations.
- Financial accounting and validation.
- Mutation testing.
- Static verification.
- Frontend functionality.
- Production build verification.
- Onyx testnet transaction flows.

Passing tests provides evidence that specific behaviours work under the tested conditions. It does not prove that the protocol is free of vulnerabilities or safe for production use.

## 11.2 Development Environment

Cribb's development environment uses the Gno toolchain for smart contract development and testing, alongside the JavaScript ecosystem for frontend development.

The main components include:

| Component | Purpose |
|---|---|
| Go and Gno toolchain | Smart contract development and testing |
| Gno test environment | Package and realm verification |
| Node.js | Frontend development and build tooling |
| npm | Frontend dependency and script management |
| Vite | Frontend development server and production bundling |
| Adena | Wallet connection and transaction authorization |
| Gno.land Onyx | Testnet deployment and transaction verification |

Developers should use compatible versions of the Gno toolchain and frontend dependencies when reproducing test results.

The repository's configuration files and deployment documentation should be treated as the source of truth for the required versions and commands.

## 11.3 Pure Package Tests

The pure package contains reusable financial logic, protocol types, and validation rules.

Its tests focus on verifying calculations and expected behaviour independently of persistent realm execution.

The reported development verification results include:

**32 tests passed**

Areas covered include:

- Protocol type behaviour.
- Risk configuration validation.
- Financial calculations.
- Interest-rate model behaviour.
- Accounting-related logic.
- Boundary conditions and invalid inputs.

Pure package tests help identify calculation and validation errors before those components are used by the persistent realm.

Passing these tests does not establish that every possible financial edge case has been covered.

## 11.4 Realm Tests

Realm tests exercise the stateful lending application and its interactions with persistent protocol state.

The reported development verification results include:

**60 tests passed**

The realm testing scope includes the core lending lifecycle and relevant state transitions.

Areas exercised include:

- Market creation.
- Liquidity supply.
- Supplier withdrawals.
- Collateral deposits.
- Collateral withdrawals.
- Borrowing.
- Repayment.
- Market accounting.
- Validation and failure conditions.

Realm tests are important because correct standalone calculations do not automatically guarantee correct state transitions.

The realm must also maintain consistent accounting across multiple operations and user interactions.

## 11.5 Mutation Testing

Mutation testing evaluates whether the test suite can detect intentionally introduced changes to program behaviour.

Rather than only checking whether tests pass against the original implementation, mutation testing introduces controlled defects and checks whether the tests detect them.

Cribb's reported mutation testing result is:

**16/16 mutations caught**

This indicates that all 16 tested mutations were detected by the available test suite.

Mutation testing provides additional evidence of test effectiveness, but its scope is limited to the mutations that were introduced.

It does not establish that every possible vulnerability or implementation defect would be detected.

## 11.6 Static Verification

Static verification checks source code and project structure without relying exclusively on executing the application.

Cribb's reported development checks include static checks that completed successfully.

Static checks are intended to help identify issues such as:

- Invalid source structure.
- Compilation problems.
- Inconsistent declarations.
- Certain classes of implementation errors.
- Problems detectable through configured analysis tools.

The exact checks and tool versions should be taken from the repository's development scripts and verification documentation.

A successful static check does not replace runtime testing, manual review, or independent security analysis.

## 11.7 Frontend Tests

The frontend is responsible for presenting protocol information and preparing user interactions.

Frontend testing helps verify application behaviour independently of the underlying realm's financial correctness.

The reported frontend verification completed successfully.

Relevant testing areas include:

- Application rendering.
- Market data presentation.
- User interaction flows.
- Input validation.
- Wallet-related interface behaviour.
- Transaction state presentation.
- Error handling.

Frontend tests should not be interpreted as proof that every Adena wallet interaction or on-chain transaction flow works under all network conditions.

Wallet compatibility and transaction execution must also be verified against the actual Onyx deployment.

## 11.8 Production Build Verification

Cribb's frontend uses Vite to generate its production build.

The reported production build verification completed successfully.

A successful production build demonstrates that the frontend can be compiled and bundled using the configured build process.

It helps identify issues such as:

- Invalid imports.
- Syntax errors.
- Missing build dependencies.
- Certain module-resolution problems.
- Build-time configuration errors.

A successful build does not establish that the deployed frontend is correctly configured or that every user interaction works after deployment.

Deployment configuration, environment variables, RPC connectivity, and wallet integration require separate verification.

## 11.9 Onyx Testnet Lifecycle Verification

Cribb has undergone development verification against the Gno.land Onyx testnet.

The reported testnet verification exercised the core lending lifecycle.

The intended lifecycle includes:

1. Creating a lending market.
2. Supplying GNOT liquidity.
3. Depositing supported GRC20 collateral.
4. Borrowing GNOT.
5. Repaying outstanding debt.
6. Withdrawing eligible collateral and supplied liquidity.

This provides evidence that the tested lending operations can interact with the deployed realm under the conditions exercised.

Testnet verification is not equivalent to a formal security audit or exhaustive economic testing.

It does not establish that the protocol will behave safely under all market conditions, adversarial inputs, high utilization, oracle failures, or network disruptions.

## 11.10 Known Test Coverage Gaps

Testing remains an ongoing part of Cribb's development.

Important areas requiring additional verification include:

### Liquidation

Liquidation behaviour requires further dedicated testing across healthy, unhealthy, and edge-case positions.

Testing should examine collateral seizure, debt reduction, incentives, rounding, and insufficient collateral scenarios.

### Oracle Failure Conditions

Additional testing should cover stale reports, insufficient quorum, incorrect reporter behaviour, invalid price updates, and unusual price movements.

### Adversarial Market Conditions

The protocol should be evaluated under high utilization, rapidly changing collateral prices, limited liquidity, and simultaneous user operations.

### Accounting Edge Cases

Further testing should cover rounding boundaries, share conversions, interest accrual over time, partial repayment, and repeated supply and withdrawal operations.

### External Token Behaviour

Additional verification should cover unsupported token behaviour, failed transfers, unusual token implementations, and decimal precision mismatches.

### Wallet and Transaction Reliability

Frontend and Adena transaction flows should continue to be tested against the actual network, including rejected transactions, RPC failures, and delayed confirmations.

These areas represent ongoing verification requirements, not claims that the corresponding issues have already been found.

## 11.11 Reproducing Verification Results

Developers who want to reproduce the available results should begin by cloning the project repository:

`https://github.com/samuelegin/Cribb-Finance`

They should then:

1. Install the required Gno toolchain.
2. Install the required frontend dependencies.
3. Inspect the repository's development and deployment instructions.
4. Run the pure package tests.
5. Run the persistent realm tests.
6. Execute the configured static checks.
7. Run the frontend test suite.
8. Generate the production frontend build.
9. Where appropriate, repeat the documented Onyx testnet lifecycle.

The exact commands depend on the repository's current scripts and Gno package layout.

Developers should inspect the repository README and deployment documentation rather than relying on guessed command names.

Test results should be recorded alongside the commit being tested and the versions of the relevant tools.

## 11.12 Interpreting Test Results

Testing results should be understood in context.

| Verification area | Reported result | What it demonstrates |
|---|---|---|
| Pure package | 32 tests passed | Tested financial logic and validation behaviour |
| Realm | 60 tests passed | Tested persistent realm operations |
| Mutation testing | 16/16 caught | All introduced test mutations were detected |
| Static checks | Passed | Configured static verification completed |
| Frontend tests | Passed | Configured frontend tests completed |
| Production build | Passed | Vite production build completed |
| Onyx lifecycle | Exercised | Core lending flow was tested against the testnet |

These are development verification results reported for the project. They should be reproduced against the relevant repository revision before being presented as the results of a newer release.

## 11.13 Security Verification Disclaimer

Testing is an important part of protocol development, but it is not a substitute for independent security review.

Cribb has not undergone an independent security audit.

The reported test results do not guarantee protection against:

- Smart contract vulnerabilities.
- Oracle manipulation.
- Accounting errors outside tested cases.
- Unexpected external token behaviour.
- Economic attacks.
- Network-level failures.
- Unanticipated interactions between markets and users.

Cribb remains experimental software deployed on Gno.land Onyx testnet.

Do not use real funds or treat the current verification results as evidence of production readiness.

## 11.14 Summary

Cribb uses pure package tests, realm tests, mutation testing, static verification, frontend tests, production builds, and Onyx testnet lifecycle checks to evaluate its implementation.

The reported results provide a foundation for continued development and verification.

Further work is required, particularly around liquidation, oracle failure conditions, adversarial market scenarios, and independent security review.

Testing remains an ongoing process as the protocol evolves.