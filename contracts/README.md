# Cribb Finance Contracts

Cribb Finance is an isolated lending protocol for Gno.land. This directory contains the Gno contract source, tests, deployment records and security documentation.

> **Status:** Deployed on Onyx testnet. Unaudited. Not production-ready. Not safe for real funds.

## Current deployment

- Network: Gno.land Onyx (`onyx-1`)
- Realm: `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`
- Realm address: `g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2`
- Collateral integration: GRC20 registry adapter implemented, deployed and verified.
- Markets: WUGNOT Market 1 and GNS Market 2 exist on-chain.
- Oracle: reporter-based on-chain oracle.
- Native GnoSwap TWAP reader: implemented and tested; automated price publication is not active.

GNS Market 2 currently has no oracle price and is not borrow-ready. WUGNOT Market 1's latest recorded state was paused with a stale price.

## Important source/deployment distinction

The local source includes a Phase 1 fix for debt-free collateral withdrawals when a market is paused or its oracle price is unusable.

This fix has passed local tests but **has not been deployed to Onyx**. Do not assume the deployed realm contains the latest local source.

## Documentation

| File | Purpose |
|---|---|
| `SECURITY_NOTES.md` | Security assumptions, threat model and unresolved risks |
| `DEPLOYMENT_ONYX.md` | Onyx deployment record and verified market state |
| `BUILD_STATUS.md` | Current source and verification status |
| `CHANGELOG.md` | Implementation and change history |
| `VERIFY_WINDOWS.md` | Windows verification instructions |

Historical audit and milestone documents are retained as records of earlier development stages. Their status statements may be superseded by the current documents above.

## Safety

Cribb Finance is an experimental testnet protocol. Local tests and successful testnet interactions are not an independent security audit and do not establish safety for real funds. Do not deposit funds that cannot be lost.
:::