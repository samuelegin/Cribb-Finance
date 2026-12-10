# Cribb Finance — Onyx Deployment Record

> **Network:** Gno.land Onyx testnet  
> **Chain ID:** `onyx-1`  
> **RPC:** `https://rpc.onyx.testnets.gno.land:443`  
> **Status:** Deployed testnet experiment — unaudited, not production ready.

## 1. Deployed realm

| Field | Value |
|---|---|
| Realm path | `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |
| Realm address | `g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2` |
| Network | `onyx-1` |
| Gno version used for local verification | `v1.8.0` |

The Cribb realm is deployed on Onyx. The initial deployment transaction hash and height are not included in the currently verified project record and are intentionally not guessed here.

## 2. Deployed markets

### Market 1 — WUGNOT

- Collateral: `gno.land/r/gnoland/wugnot.wugnot`
- Token decimals: 0
- Latest recorded state: paused.
- A price existed, but the latest recorded price was stale.
- Latest recorded accounting snapshot: total cash 1 ugnot, supply assets 1, borrow 0, reserves 0, cash 1.

### Market 2 — GNS

- Collateral path: `gno.land/r/gnoswap/gns.GNS`
- Canonical registry token key: `gno.land/r/gnoswap/gns.GNS.0000000`
- Token decimals: 6
- Creation height: `1,756,147`
- Creation transaction hash: `0kDdcXYMAVuyhHcORqVUAgttaFWd/HMhUJxK03UM+ho=`
- LTV: 70%
- Liquidation threshold: 80%
- Liquidation bonus: 5%
- Base rate: 2%
- Low slope: 8%
- High slope: 300%
- Kink: 80%
- Reserve factor: 10%
- Maximum price age: 1,000 blocks
- Maximum price jump: 2,000 bps
- Minimum debt: 1,000
- Minimum oracle quorum: 1
- Registered reporters: 1
- Paused: false at the recorded verification point
- Oracle price: **none** (`oracle.hasPrice=false`)

Market 2 was successfully created and verified on-chain. It does not have a usable price and must not be described as borrow-ready.

## 3. Collateral registry integration

The GRC20 registry integration has been implemented and deployed. The Onyx registry and token integration have been verified.

The GNS market uses the registry lookup path:

`gno.land/r/gnoswap/gns.GNS`

The canonical registry token key is:

`gno.land/r/gnoswap/gns.GNS.0000000`

GNS metadata observed during verification:

- Decimals: 6
- Total supply: `150000000000000` (raw token units)

WUGNOT metadata observed during verification:

- Decimals: 0
- Total supply: `2271313509` (raw token units)

Registry verification does not establish that every registered token is safe collateral.

## 4. Frontend connection

The frontend is a Vite/React application using Adena wallet connectivity.

The Onyx environment configuration is:

```env
VITE_GNO_CHAIN_ID=onyx-1
VITE_GNO_RPC_URL=https://rpc.onyx.testnets.gno.land:443
VITE_REALM=gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
VITE_REALM_ADDR=g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2
```

Frontend connection and wallet interaction have been tested against Onyx. The frontend does not intentionally simulate successful transactions.

A successful wallet connection is not proof that every contract operation is safe or available. Transaction availability depends on the deployed realm state, market configuration, balances, allowances and oracle conditions.

## 5. Oracle and updater status

The on-chain oracle uses registered reporters and market-specific quorum and freshness rules.

The native GnoSwap TWAP reader has been implemented and tested against captured Onyx pool fixtures. The configured pool is:

`gno.land/r/gnoland/wugnot.wugnot:gno.land/r/gnoswap/gns.GNS:3000`

Live pool metadata has been verified, including pool existence, token ordering and fee tier. The reader checks observations, TWAP calculations, liquidity and spot-price divergence.

**Automated price publication is not active.**

- All updater assets are disabled.
- No live updater price publication is established.
- No continuous updater operation is claimed.
- Market 2 has no submitted oracle price.
- The TWAP reader's successful tests do not establish a working production oracle service.

The Railway project configuration exists, but configuration alone is not evidence that a deployed service is running successfully or publishing prices.

## 6. Local source versus deployed code

The local contract source contains a Phase 1 debt-free collateral withdrawal fix.

The fix permits a debt-free position to withdraw collateral when the market is paused or its oracle price is unusable. Debt-bearing withdrawals remain subject to the market pause, oracle and health-factor checks.

Local verification recorded:

- Pure Gno tests: 32 passed.
- Realm Gno tests: 65 passed.
- Mutation checks: 16/16 caught.
- Two additional hand-made mutants: 2/2 caught.

**The Phase 1 fix has not been deployed to Onyx.** The deployed realm therefore must not be assumed to contain this local source change.

A future deployment must be verified against the actual on-chain code and recorded separately.

## 7. Deployment and operational limitations

- This is a testnet deployment, not a mainnet deployment.
- The contracts have not received an independent security audit.
- No real-funds safety claim is made.
- Market 2 has no usable oracle price.
- Market 1's latest recorded oracle price was stale and the market was paused.
- The native TWAP updater is not publishing prices.
- The local debt-free withdrawal fix is not deployed.
- External token-call rollback semantics require further chain-level verification.
- Gas costs have not been comprehensively measured.

Do not use this deployment for real funds.

## 8. Deployment record maintenance

For every subsequent on-chain change, record:

1. Network and chain ID.
2. Realm or package path affected.
3. Transaction hash and block height.
4. Exact source revision deployed.
5. Relevant post-deployment query results.
6. Any differences between local source and deployed code.

Do not mark a change deployed merely because local tests pass or a transaction was submitted. Confirm the resulting on-chain state first.

## 9. Related documents

- `SECURITY_NOTES.md` — security assumptions and unresolved risks.
- `BUILD_STATUS.md` — current source and verification status.
- `CHANGELOG.md` — implementation and deployment history.
- `../updater/README.md` — oracle updater implementation and operational status.