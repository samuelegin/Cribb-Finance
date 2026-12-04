# 04 — User Guides

## 4.1 Before You Begin

Before interacting with Cribb Finance, make sure you have:

- An Adena wallet installed and configured.
- Access to the Gno.land Onyx testnet.
- Your wallet configured for the `onyx-1` network.
- Testnet GNOT for transaction fees and lending operations.
- A supported, registered GRC20 token if you intend to create a market or deposit collateral.
- The correct collateral token path and its required decimal precision.

Cribb is currently an experimental testnet application. Use testnet assets only. Never use a wallet containing funds you cannot afford to lose.

## 4.2 Connecting Your Adena Wallet

Cribb uses Adena to connect users to the Gno.land network and authorize blockchain transactions.

To connect:

1. Open the Cribb application.
2. Select **Connect Adena**.
3. Choose Adena if prompted.
4. Review the connection request in your wallet.
5. Approve the connection.
6. Confirm that your wallet address is displayed in the application.

Connecting a wallet allows the application to identify your address and prepare transactions. It does not automatically authorize every future transaction.

State-changing operations require individual wallet authorization.

Before signing, verify that the wallet is connected to the intended network and that the transaction details match the action you want to perform.

## 4.3 Exploring Lending Markets

The markets interface provides an overview of available Cribb lending markets.

Each market is associated with a specific GRC20 collateral token and has its own financial state and risk configuration.

When exploring a market, pay attention to:

- Market ID.
- Collateral token.
- Market creator.
- Total supplied GNOT.
- Total borrowed GNOT.
- Available liquidity.
- Utilization.
- Borrowing rate.
- LTV and liquidation threshold.
- Oracle availability and price information.
- Market status.

A market's total supplied assets should not be confused with its immediately available liquidity. Some supplied GNOT may already be borrowed.

Before supplying or borrowing, review the market's collateral configuration, oracle state, available liquidity, and risk parameters.

## 4.4 Creating a Lending Market

Cribb allows users to create isolated lending markets for supported registered GRC20 collateral assets.

Market creation establishes a market configuration. It does not automatically supply liquidity or guarantee that borrowers will use the market.

A typical market creation workflow is:

1. Connect your Adena wallet.
2. Open the market creation interface.
3. Enter the registered GRC20 collateral token path.
4. Configure the market's risk parameters.
5. Review the token's decimal precision.
6. Configure the oracle quorum and related validation parameters.
7. Review the complete configuration.
8. Submit the market creation transaction.
9. Approve the transaction in Adena.
10. Wait for the transaction to be processed.
11. Verify that the new market appears in the market list.

The configuration includes borrowing limits, liquidation settings, interest-rate parameters, reserve allocation, and oracle validation settings.

Market creators should understand the consequences of these parameters before submitting the transaction.

The exact configuration fields and validation rules are documented in **[Market Creation Guide]**.

**Important:** Creating a market does not make it immediately useful to borrowers. The market needs GNOT liquidity before borrowing can take place.

## 4.5 Supplying GNOT

Supplying GNOT allows users to provide liquidity to an existing lending market.

In return, the protocol records supply shares representing the user's proportional claim on the market's lending assets.

To supply:

1. Connect your Adena wallet.
2. Open the market you want to supply to.
3. Select the supply action.
4. Enter the amount of GNOT.
5. Review the amount and market details.
6. Submit the transaction.
7. Approve the transaction in Adena.
8. Wait for network processing.
9. Refresh or reopen your position to verify the updated supply balance.

The amount supplied is reflected in the market's accounting through supply shares.

As interest accrues, the asset value represented by those shares may change.

**Things to understand before supplying:**

- Supplied liquidity is exposed to borrower repayment and collateral risks.
- Borrowed GNOT may not be immediately available for withdrawal.
- Interest rates and returns are variable.
- A displayed rate is not a guaranteed yield.
- Market and smart contract risks remain.

## 4.6 Withdrawing Supplied Liquidity

Lenders can withdraw available supplied liquidity, subject to the market's accounting and withdrawal constraints.

To withdraw:

1. Connect the wallet that holds the supply position.
2. Open the relevant market.
3. Locate your supply position.
4. Select the withdrawal action.
5. Enter the amount to withdraw.
6. Review the amount and resulting position.
7. Submit the transaction.
8. Approve it in Adena.
9. Wait for processing.
10. Verify the updated supply position and wallet balance.

A withdrawal can be limited by the market's available cash and the user's supply shares.

Even if a market has a large total supplied balance, it may not have enough unborrowed GNOT to satisfy every withdrawal request.

If a withdrawal fails, check available liquidity and the amount represented by your supply shares.

## 4.7 Approving GRC20 Collateral

Collateral deposits require the market to transfer the user's GRC20 tokens into its custody.

The GRC20 adapter interacts with the token contract to perform the required transfer.

Depending on the collateral token's implementation and the wallet integration, a separate token approval may be required before depositing collateral.

Where an approval is requested:

1. Confirm that the token is the intended collateral asset.
2. Review the spender address and approval amount.
3. Approve only the allowance required for the intended interaction.
4. Wait for the approval transaction to complete.
5. Return to Cribb and continue with the collateral deposit.

An approval grants a token contract permission to transfer tokens within the approved allowance. It is not itself a collateral deposit.

Never approve an unfamiliar token or spender without verifying the details.

## 4.8 Depositing Collateral

Depositing collateral adds GRC20 tokens to a user's position in a specific market.

The deposited collateral can support borrowing, subject to the market's LTV, oracle price, and other risk checks.

To deposit:

1. Connect your Adena wallet.
2. Open the market associated with the collateral token.
3. Confirm that the market accepts the token you hold.
4. Complete any required token approval.
5. Select the collateral deposit action.
6. Enter the amount of collateral.
7. Review the token and amount.
8. Submit the transaction.
9. Approve it in Adena.
10. Wait for processing.
11. Verify that your collateral balance has increased.

Collateral is associated with the selected market. Depositing collateral does not automatically create a borrow position.

The displayed collateral value depends on the market's usable oracle price. If the oracle price is unavailable or invalid, price-dependent operations may be restricted.

## 4.9 Borrowing GNOT

Borrowing allows users to access available GNOT liquidity by using deposited GRC20 collateral as security.

The amount a user can borrow depends on:

- The value of deposited collateral.
- The market's LTV.
- Existing outstanding debt.
- Accrued interest.
- Oracle price availability.
- Available market liquidity.
- Minimum debt requirements and other protocol checks.

To borrow:

1. Connect your Adena wallet.
2. Open the market where you deposited collateral.
3. Confirm that your collateral position is recognized.
4. Review the market's oracle status and available liquidity.
5. Select the borrow action.
6. Enter the amount of GNOT.
7. Review the resulting debt and position health.
8. Submit the transaction.
9. Approve it in Adena.
10. Wait for processing.
11. Verify the updated debt position and wallet balance.

A successful borrow creates a debt obligation represented by debt shares.

Interest accrues over time according to the market's utilization-based interest-rate model.

Do not assume that the maximum displayed borrowing capacity is an amount that should be borrowed. Leaving a safety margin can reduce the chance of liquidation if collateral prices change.

## 4.10 Repaying Debt

Repayment reduces or clears a borrower's outstanding GNOT debt.

The repayment amount must account for accrued interest and the current debt balance.

To repay:

1. Connect the wallet associated with the borrow position.
2. Open the relevant market.
3. Review the current outstanding debt.
4. Select the repayment action.
5. Enter the amount of GNOT to repay.
6. Review the transaction amount.
7. Submit the transaction.
8. Approve it in Adena.
9. Wait for processing.
10. Verify the updated debt balance.

Cribb's repayment operation accepts GNOT attached to the transaction and applies it against the outstanding debt.

If the repayment exceeds the amount required to clear the debt, the protocol's repayment logic determines how the excess is handled. Review the transaction result and the updated position rather than assuming that every submitted amount will become debt repayment.

A partial repayment reduces the outstanding obligation but does not necessarily make the position safe. Check the updated health factor and collateral value.

## 4.11 Withdrawing Collateral

Users can withdraw deposited collateral when the withdrawal satisfies the market's risk checks.

Collateral supporting an outstanding borrow cannot necessarily be withdrawn in full.

To withdraw:

1. Connect the wallet holding the position.
2. Open the relevant market.
3. Review your collateral and outstanding debt.
4. Select the collateral withdrawal action.
5. Enter the amount to withdraw.
6. Review the resulting position health.
7. Submit the transaction.
8. Approve it in Adena.
9. Wait for processing.
10. Verify the updated collateral balance and wallet balance.

The protocol checks whether the withdrawal would leave the position within the permitted risk limits.

If the withdrawal would make the position unsafe, it may be rejected.

Where debt remains outstanding, consider repaying part or all of the debt before attempting a larger collateral withdrawal.

## 4.12 Monitoring Positions

The position interface helps users monitor their participation in Cribb markets.

A position may contain:

- Supplied GNOT.
- Supply shares.
- Deposited collateral.
- Collateral value.
- Outstanding debt.
- Borrow shares.
- Maximum additional borrowing capacity.
- Health factor.
- Oracle price usability.
- Liquidation eligibility.

Users should monitor their positions regularly, particularly when they have outstanding debt.

Important indicators include:

**Collateral value:** The estimated value of deposited collateral using the market's usable oracle price.

**Outstanding debt:** The current borrowing obligation, including accrued interest.

**Maximum additional borrowing:** The additional amount that may be borrowed under current market conditions and risk constraints.

**Health factor:** An indicator of how close the position is to the liquidation boundary.

**Oracle usability:** Whether the oracle data currently satisfies the protocol's requirements for price-dependent operations.

A position can become less healthy because collateral value decreases or outstanding debt increases.

A displayed position is based on the market state and height used by the application. It should not be treated as a guarantee that a transaction will still pass when submitted.

## 4.13 Understanding Transaction States

Cribb interacts with the Gno.land network through wallet-authorized transactions.

While an operation is being prepared and processed, the application shows one of the following states:

| State | Meaning |
|---|---|
| Confirm in Adena… | The application is waiting for you to review and authorize the transaction in your wallet |
| Pending | The transaction has been sent to the network and the application is waiting for on-chain confirmation; the transaction hash is shown with an explorer link |
| Confirmed on-chain | The transaction was found on-chain and executed without an error |
| Rejected in wallet | You rejected the wallet request; nothing was sent |
| Failed | The transaction was rejected or execution failed; the reported error is shown |
| Not confirmed | The transaction was submitted but not confirmed within 60 seconds; check the explorer before retrying |

A wallet approval is not the same as successful transaction execution. Always check the final transaction result before assuming that a deposit, withdrawal, borrow, or repayment succeeded.

If a transaction fails, inspect the reported error and verify the on-chain state before attempting it again.

Avoid submitting repeated transactions while an earlier transaction is still unresolved.

## 4.14 Troubleshooting Common Errors

### Wallet not connected

**Possible cause:** Adena is not connected or the connection has been interrupted.

**What to do:**

- Reconnect your wallet.
- Confirm the selected account.
- Refresh the application if necessary.

### Wrong network

**Possible cause:** The wallet is connected to a network other than Onyx testnet.

**What to do:**

- Confirm the network is `onyx-1`.
- Check that the RPC and application configuration point to the intended testnet.
- Retry only after confirming the correct network.

### Insufficient GNOT

**Possible cause:** The wallet does not have enough GNOT to cover the transaction amount and network fees.

**What to do:**

- Check your GNOT balance.
- Obtain additional Onyx testnet GNOT if needed.
- Retry with an appropriate amount.

### Unsupported or unregistered collateral token

**Possible cause:** The supplied token path is not recognized by the GRC20 registry or is not supported by the market.

**What to do:**

- Verify the complete token path.
- Confirm that the token is registered.
- Check that the token's decimals match the market configuration.
- Do not assume that every GRC20 token is supported automatically.

### Token transfer or approval failure

**Possible cause:** The token approval is missing, insufficient, or the token transfer cannot be completed.

**What to do:**

- Confirm that you are interacting with the intended token.
- Check the allowance if the token requires approval.
- Verify your token balance.
- Review the wallet's transaction error.

### Insufficient market liquidity

**Possible cause:** The market does not have enough available GNOT for the requested borrow or withdrawal.

**What to do:**

- Check available liquidity.
- Reduce the requested amount.
- Retry only after liquidity conditions change.

### Borrowing limit exceeded

**Possible cause:** The requested borrow would exceed the permitted collateral-based borrowing capacity.

**What to do:**

- Reduce the requested borrowing amount.
- Deposit additional eligible collateral.
- Review the market's LTV and current oracle price.
- Account for existing debt and accrued interest.

### Oracle price unavailable

**Possible cause:** The market does not have a usable price because of missing reports, insufficient quorum, stale data, or validation failure.

**What to do:**

- Check the market's oracle status.
- Avoid relying on an unavailable or invalid price.
- Wait for valid reports or resolution of the oracle issue.

Some price-dependent operations may remain unavailable while the oracle is unusable.

### Collateral withdrawal rejected

**Possible cause:** The requested withdrawal would leave the borrow position outside the permitted risk limits.

**What to do:**

- Reduce the withdrawal amount.
- Repay some outstanding debt.
- Review the collateral value and health factor.

### Transaction failed

**Possible cause:** A contract validation, token transfer, network, or wallet execution error occurred.

**What to do:**

- Read the full error message.
- Confirm the transaction was not successfully executed before retrying.
- Check the relevant market and user position again.
- If the issue persists, report the error with the market ID and transaction details. Never share private keys or wallet recovery phrases.

## 4.15 Safe Interaction Practices

Before submitting any transaction:

- Verify the selected market and collateral token.
- Confirm the amount and asset being transferred.
- Review the transaction in Adena.
- Check that the wallet is connected to Onyx testnet.
- Understand the effect on your collateral, debt, or supply position.
- Check oracle availability before price-dependent operations.
- Keep enough GNOT available for transaction fees.
- Never share your wallet recovery phrase or private key.

Cribb is experimental and unaudited. Do not deposit real funds or rely on the protocol for financial activity.

## 4.16 Summary

The main user workflows in Cribb are:

- **Create a market:** Establish an isolated market with its own collateral and risk configuration.
- **Supply GNOT:** Provide liquidity and receive supply shares.
- **Deposit collateral:** Add eligible GRC20 assets to a market position.
- **Borrow GNOT:** Access liquidity against deposited collateral.
- **Repay debt:** Reduce or clear outstanding borrowing.
- **Withdraw assets:** Remove eligible supplied liquidity or collateral when protocol constraints permit.

Every state-changing operation requires careful review and wallet authorization. Users should monitor their positions and understand the risks of collateral volatility, oracle failures, liquidity constraints, and smart contract execution.

Cribb is currently deployed on Gno.land Onyx testnet for experimentation and development. It is not audited, is not production-ready, and is not safe for real funds.

Related reading: [Protocol Concepts], [Market Creation Guide], [Oracle System] and [Risk Framework].
