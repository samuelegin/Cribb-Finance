# 16 — Reference

## 16.1 Glossary

**Adena:** A wallet used to connect to and interact with applications on the Gno.land network.

**Bad Debt:** Debt that cannot be fully recovered from a borrower's collateral. Cribb recognises it when a liquidation exhausts the collateral: reserves absorb it first, and the remainder is written down across suppliers.

**Basis Points (bps):** One hundredth of a percent. Cribb's risk parameters and rates are expressed in basis points.

**Circuit Breaker:** An oracle safeguard that trips when a reported price moves beyond the allowed jump from the last accepted price. While it is tripped, borrowing, collateral withdrawals and liquidations are blocked until the administrator recovers the oracle.

**Borrower:** A user who deposits collateral and borrows available assets from a lending market.

**Collateral:** An asset deposited to secure a loan.

**GNOT:** The native token of the Gno.land network. Cribb uses GNOT as its lending liquidity and borrowing asset.

**GRC20:** A fungible token standard used within the Gno.land ecosystem. Cribb uses eligible GRC20 assets as collateral.

**Isolated Market:** An independent lending market with its own liquidity, accounting, risk parameters, and oracle configuration.

**Liquidation:** A risk-management process intended to reduce outstanding debt when a borrower's position no longer satisfies the market's collateral requirements.

**Liquidation Bonus:** The extra collateral value a liquidator receives for repaying a borrower's debt.

**Liquidation Threshold:** The loan-to-value level above which a position becomes liquidatable. It is always higher than the market's maximum LTV.

**Loan-to-Value (LTV):** The maximum borrowing value permitted relative to the value of deposited collateral. In Cribb it limits opening or increasing a borrow, while the liquidation threshold decides when a position can be liquidated.

**Market Utilization:** The proportion of available lending liquidity that is currently borrowed.

**Oracle:** A system that supplies external or reported price information to a smart contract.

**Quorum:** The minimum number of registered oracle reporters with a fresh price observation that a market requires. The market creator sets it between 1 and 32.

**Reporter:** An address authorized by the administrator to submit prices to the oracle.

**Reserve Factor:** The portion of accrued interest allocated to a market's reserves instead of suppliers. It cannot exceed 50%.

**Shares:** Units that represent a proportional claim on a market's supplied assets or debt. Supply and borrow positions are tracked in shares.

**Supplier:** A user who deposits GNOT into a lending market to make liquidity available to borrowers.

**Realm:** A persistent smart contract environment in Gno.land that stores state and exposes application operations.

**Package:** A reusable Gno code package. Cribb separates reusable protocol logic from its persistent realm implementation.

## 16.2 Frequently Asked Questions

### What is Cribb Finance?

Cribb is a permissionless lending protocol for Gno.land. It allows users to create isolated lending markets, supply GNOT liquidity, and borrow GNOT against eligible GRC20 collateral.

### What network does Cribb currently use?

Cribb targets the Gno.land Onyx testnet, where the project owner reports a testnet deployment. It is not available on mainnet.

### Which asset is used for lending?

The protocol uses native GNOT as its lending liquidity and borrowing asset.

### Which assets can be used as collateral?

Any GRC20 token registered in the Gno.land GRC20 registry can be used as collateral, provided its decimals match the market configuration (up to 18). There is no allowlist, so registration is not a statement that a token is safe or liquid. Each collateral token can have only one market.

### Can anyone create a market?

Yes. Market creation is permissionless and needs no administrator approval. The risk parameters and quorum must pass validation, the token must be registered, and a market for that token must not already exist.

### Does creating a market automatically provide liquidity?

No. Market creation and liquidity provision are separate operations. A market can be created without its creator supplying liquidity.

### Can I supply liquidity without creating a market?

Yes. Users can supply liquidity to an existing market without being its creator, subject to available market conditions.

### How do suppliers earn interest?

Suppliers may earn interest from borrowing activity. The applicable rate depends on market utilization and the configured interest-rate model. Returns are not guaranteed.

### How is borrowing capacity determined?

Borrowing capacity depends on collateral value, the market's maximum LTV, oracle pricing, existing debt, and available market liquidity.

### What happens when a position becomes undercollateralized?

The protocol's liquidation mechanism is intended to address positions that fall below the required collateral threshold. However, liquidation behavior requires further dedicated verification and should not be treated as production-proven.

### Is Cribb audited?

No independent security audit has been completed.

### Is Cribb safe for real funds?

No. Cribb is experimental testnet software. Users should not deposit assets of real-world value.

### Is GnoSwap integrated?

GnoSwap integration is planned. No GnoSwap code exists in the repository, and it is not an active feature.

### Who sets the price used for collateral?

Authorized reporters submit prices, and the oracle uses the median of fresh submissions once the market's quorum is met. Reporter honesty is a trust assumption. See Security and Oracle System.

### Who controls the administrator role?

The initial administrator is the namespace owner address. The administrator manages reporters, pausing and oracle recovery, but cannot withdraw funds or change positions.

## 16.3 Supported Networks

**Current development network**

| Property | Value |
|---|---|
| Network | Gno.land Onyx Testnet |
| Chain ID | `onyx-1` |
| RPC endpoint | `https://rpc.onyx.testnets.gno.land:443` |
| Environment | Testnet |
| Explorer | `https://onyx.testnets.gno.land` |
| Mainnet support | Not currently available |

The network configuration may change as the Gno.land ecosystem evolves. Confirm the current values against the official Gno.land documentation.

## 16.4 Contract Addresses

**Cribb Finance deployment**

| Property | Value |
|---|---|
| Realm path | `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |
| Realm address | `g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2` |

The realm path identifies the deployed Cribb application realm.

The realm address is derived from the realm path and can be read on-chain with `RealmAddress()`. Always verify the deployment and network before interacting with contracts.

## 16.5 Package Paths

| Component | Gno path |
|---|---|
| Pure protocol package | `gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |
| Persistent realm | `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |

The pure package contains reusable protocol logic and types, while the realm manages persistent application state and user-facing operations.

## 16.6 Important Links

- **Source code:** https://github.com/samuelegin/Cribb-Finance
- **Gno.land:** https://gno.land/
- **Gno.land Onyx RPC:** https://rpc.onyx.testnets.gno.land:443
- **Cribb application and documentation:** https://cribb-finance.vercel.app
- **Onyx explorer:** https://onyx.testnets.gno.land

The project has not published official community channels yet.

## 16.7 Changelog

This documentation should evolve alongside the protocol.

Each published documentation release should record:

- Documentation version
- Publication date
- Sections added or updated
- Relevant protocol changes
- Repository revision where applicable

**Initial documentation release:** December 2026. It covers sections 1 to 16: Introduction, Getting Started, Protocol Concepts, User Guides, Market Creation Guide, Protocol Architecture, Smart Contract Reference, Oracle System, Risk Framework, Developer Integration, Testing and Verification, Deployment and Operations, Security, Roadmap, Contributing and Reference.

The documentation should be reviewed whenever contract interfaces, market configuration, deployment details, or protocol behavior changes.

## 16.8 License

Cribb Finance is released under the MIT License. Refer to the repository's `LICENSE` file for the authoritative text.

The repository also contains vendored upstream Gno packages, used for local testing and unmodified, which keep their own upstream terms. For example, the `cford32` package carries a notice from The Go Authors. Do not assume that every file in the repository is covered by the MIT License.

---

**Documentation complete.**

Cribb Finance — The Permissionless Credit Layer for Gno.land.