# 02 — Getting Started

## Quick Start

Cribb Finance runs on the Gno.land Onyx testnet. To interact with lending markets, you need an Adena wallet configured for Onyx, some testnet GNOT for transaction fees and lending operations, and a supported GRC20 token if you want to use collateral.

Follow these steps to get started:

1. Install and set up the Adena wallet.
2. Fund your wallet with testnet GNOT.
3. Open the Cribb Finance application.
4. Connect Adena and approve the connection request.
5. Confirm that your wallet is connected to the Onyx testnet.
6. Explore the available lending markets.
7. Supply GNOT or deposit supported GRC20 collateral to begin using a market.

Cribb is an experimental testnet application. Only use testnet assets, and never transfer real funds or share your wallet recovery phrase or private keys.

## Understanding Gno.land and Onyx

[Gno.land](https://gno.land) is a blockchain platform built around the Gno programming language. It provides an environment for deploying and interacting with smart contracts known as realms.

Cribb Finance is deployed on **Onyx**, the Gno.land testnet.

The network configuration is:

| Setting | Value |
|---|---|
| Network | Gno.land Onyx Testnet |
| Chain ID | `onyx-1` |
| RPC endpoint | `https://rpc.onyx.testnets.gno.land:443` |
| Explorer | `https://onyx.testnets.gno.land` |
| Faucet | `https://faucet.gno.land` |

The Cribb protocol is deployed at:

`gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

Its pure financial logic package is published separately at:

`gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb`

The realm maintains persistent protocol state and exposes the operations used by the application. The pure package contains reusable financial types and calculations.

**Important:** Make sure your wallet is connected to Onyx. Assets and transactions on other networks are not interchangeable with Onyx testnet assets.

## Connecting Adena Wallet

Cribb uses Adena for wallet connectivity and transaction signing.

Adena allows users to connect an account, authorize application interactions, and approve transactions before they are submitted to the Gno.land network.

### Before connecting

1. Install the Adena wallet browser extension from its official source.
2. Create a wallet or import an existing testnet wallet.
3. Complete the wallet setup and secure your recovery phrase.
4. Make sure you can access your wallet and its account.

Never share your recovery phrase or private key with Cribb, another website, or anyone claiming to provide support.

### Connect your wallet

1. Open the Cribb Finance application.
2. Select the wallet connection option.
3. Choose or authorize Adena when prompted.
4. Review the connection request in Adena.
5. Approve the request to allow Cribb to access your public wallet account.

The integration uses Adena's account-establishment and account-retrieval methods to establish the connection and identify the active account.

### Network verification

Cribb is configured for the Onyx testnet (`onyx-1`).

The frontend checks the connected wallet against the application's configured Gno network. If a network switch is required, the integration requests the appropriate network through Adena.

If the wallet is connected to an unsupported network, resolve the network mismatch before attempting protocol transactions.

Connecting a wallet does not automatically authorize transactions or transfer funds. Each state-changing operation requires its own wallet approval.

## Accessing the Cribb Application

Open the official Cribb Finance application using its published application URL.

After the application loads, you can explore the available markets and inspect their displayed information.

The application interacts with the deployed Cribb realm on Onyx. Its configured RPC endpoint is:

`https://rpc.onyx.testnets.gno.land:443`

You can also inspect the deployed realm through the [Onyx Gno explorer](https://onyx.testnets.gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb).

**Application URL:** [cribb-finance.vercel.app](https://cribb-finance.vercel.app)

## Exploring Lending Markets

A lending market is an isolated environment where users can supply GNOT liquidity and borrow against a supported GRC20 collateral asset.

Each market has its own configuration and accounting.

When exploring a market, pay attention to:

- **Collateral asset:** The GRC20 token accepted by the market.
- **Available liquidity:** The amount of GNOT available for borrowing.
- **Supplied liquidity:** The GNOT currently supplied by lenders.
- **Borrowed amount:** The outstanding GNOT debt in the market.
- **Interest rate:** The applicable borrowing and supply rates.
- **Risk parameters:** The market's collateralization and liquidation configuration.
- **Oracle information:** The reported collateral price and its freshness.

Market availability and displayed values depend on the current on-chain state.

Creating a market does not automatically provide it with liquidity. Similarly, supplying liquidity does not require you to create the market.

For a deeper explanation, see [Protocol Concepts] and [Market Creation Guide].

## First-Time User Guide

There are two main ways to participate in a Cribb lending market: supplying liquidity or borrowing against collateral.

### Option A: Supply GNOT

Suppliers provide native GNOT liquidity to a market.

1. Connect your Adena wallet.
2. Open the market you want to participate in.
3. Review the market's collateral asset, available liquidity, and interest information.
4. Enter the amount of GNOT you want to supply.
5. Review the transaction details.
6. Approve the transaction in Adena.
7. Wait for the transaction to be confirmed.
8. Check your updated supply position.

Supplying GNOT is a native-token transaction. The application attaches the supplied amount directly to the market's supply operation. A separate GRC20 approval is not required for supplying GNOT.

### Option B: Borrow GNOT

Borrowers use supported GRC20 tokens as collateral to access available GNOT liquidity.

1. Connect your Adena wallet.
2. Open a market that accepts your collateral token.
3. Review the market's risk parameters and oracle information.
4. Approve the required GRC20 collateral allowance.
5. Deposit the collateral into the market.
6. Enter the amount of GNOT you want to borrow.
7. Review your collateralization and borrowing information.
8. Approve the borrowing transaction in Adena.
9. Wait for confirmation and inspect your updated position.

Borrowing is subject to the market's collateral requirements, oracle price, risk parameters, and available liquidity.

Do not assume that every amount of collateral supports an equivalent amount of borrowing. The market's loan-to-value requirements and other risk controls determine borrowing capacity.

### Understanding transaction approvals

Cribb uses Adena to request signatures for operations that modify on-chain state.

Depending on the operation, you may be asked to approve:

- A native GNOT supply transaction.
- A GRC20 token allowance for collateral operations.
- A collateral deposit.
- A GNOT borrowing transaction.
- A repayment or collateral withdrawal.

Review the transaction details before signing. Do not approve transactions you do not understand.

A wallet approval is not the same as transaction confirmation. Wait for the application to report that the transaction has been confirmed before assuming that an operation succeeded.

## Testnet Tokens and Prerequisites

Cribb operates on Onyx testnet. You need testnet GNOT to pay network fees and participate in lending operations.

### Getting testnet GNOT

1. Open the official [Gno.land faucet](https://faucet.gno.land).
2. Enter your Onyx wallet address.
3. Select the Onyx testnet.
4. Submit the faucet request.
5. Wait for the funding transaction.
6. Check your wallet balance before interacting with Cribb.

The faucet may enforce per-address rate limits. If a request is rejected because of a cooldown, wait before requesting again.

You can also inspect the Onyx network through the [Onyx explorer](https://onyx.testnets.gno.land).

### GNOT requirements

You may need GNOT for:

- Network transaction fees.
- Supplying liquidity.
- Repaying borrowed GNOT.
- Other protocol operations that require native-token transfers.

Keep some GNOT available for transaction fees instead of committing your entire balance to a lending operation.

### GRC20 collateral requirements

Borrowing requires a supported GRC20 collateral asset.

Before depositing collateral:

- Confirm that the token is registered and supported by the relevant market.
- Verify that the token address or realm path is correct.
- Check the token's decimals and displayed balance.
- Make sure you understand the market's collateral and oracle configuration.
- Approve the required token allowance before depositing.

Not every GRC20 token is automatically supported by every market. A token must satisfy the protocol's integration and market requirements.

### Basic prerequisites checklist

Before interacting with Cribb, make sure you have:

- [ ] A working Adena wallet.
- [ ] An Onyx testnet account.
- [ ] Testnet GNOT for fees and protocol operations.
- [ ] A supported GRC20 token if you intend to borrow.
- [ ] Access to the Cribb Finance application.
- [ ] Verified that your wallet is connected to the correct network.

## Important Testnet Notice

Cribb Finance is experimental software deployed on the Gno.land Onyx testnet.

The contracts have undergone development testing, but this does not constitute an independent security audit or establish that the protocol is safe for real funds.

Oracle behavior, liquidation mechanisms, external token integrations, and other protocol components have known limitations and require continued verification.

Use testnet assets only. Do not treat displayed rates, balances, or market parameters as financial recommendations.
