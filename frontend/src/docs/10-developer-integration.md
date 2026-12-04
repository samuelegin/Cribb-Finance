# 10 — Developer Integration

This page describes how to integrate with Cribb, based on the realm source and on the reference frontend's own RPC, wallet and parsing code (`frontend/src/lib`). The query and transaction formats below are the ones the Cribb app uses.

## 10.1 Integration Overview

Cribb provides on-chain lending infrastructure that external applications can use to discover markets, read positions and oracle state, and submit lending transactions.

It is built from a persistent Gno.land realm and a reusable pure package. The realm is the authoritative source of market and position state, and the only place where financial rules are enforced.

The main integration areas are:

- Reading market information.
- Reading user positions.
- Reading oracle data.
- Previewing share amounts for slippage guards.
- Submitting realm transactions.
- Working with registered GRC20 collateral.
- Building external applications and interfaces.

Cribb is deployed on the Gno.land Onyx testnet.

## 10.2 Network Configuration

| Property | Value |
|---|---|
| Network | Gno.land Onyx Testnet |
| Chain ID | `onyx-1` |
| RPC endpoint | `https://rpc.onyx.testnets.gno.land:443` |
| Realm path | `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |
| Realm address | `g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2` |
| Pure package | `gno.land/p/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |

The reference frontend reads its chain ID, RPC URL, realm path and realm address from environment variables (`VITE_GNO_CHAIN_ID`, `VITE_GNO_RPC_URL`, `VITE_REALM`, `VITE_REALM_ADDR`). It does not default the chain ID or RPC URL. A wrong default would silently point users at the wrong network. Follow the same approach.

Before reading data or submitting a transaction, check three things:

- The wallet's chain ID equals the chain ID you expect.
- The RPC node reports the same network (the `status` call returns it in `node_info.network`).
- If either check fails, stop reads and writes instead of showing data from the wrong chain.

If you call the RPC from a browser, the endpoint must allow cross-origin requests.

These values are testnet-specific and must not be reused as mainnet configuration.

## 10.3 Querying the Realm

Reads are made with the node's ABCI query interface, using JSON-RPC `abci_query`.

| Item | Format |
|---|---|
| Query path | `vm/qeval` |
| Query data | `<realm path>.<expression>`, for example `<realm path>.MarketCount()`, sent base64-encoded |
| Response | The result is in `response.ResponseBase.Data` (base64). Errors are in `response.ResponseBase.Error` |
| String result | Decodes to `("…" string)`. The text inside the quotes is a JSON string value |
| Integer result | Decodes to `(123 uint64)` |

How to write arguments in the expression:

- `uint64` arguments are numeric literals, for example `MarketJSON(1,12345)`. A quoted number is a type error for a `uint64` parameter.
- `address` and `string` arguments are quoted, for example `PositionJSON(1,"g1…",12345)`.

The JSON views return a JSON document as a string. You parse twice: first the `qeval` string envelope, then the JSON inside it.

The reference frontend's comments record that the `qeval` output format has not been verified against a live Onyx node. It comes from the Gno documentation and from test-VM captures. Confirm the envelope yourself on a live node before depending on it.

Other useful queries:

- **Latest block height:** the JSON-RPC `status` call returns it in `sync_info.latest_block_height`. Use it as `asOfHeight`.
- **Native balance:** the ABCI path `bank/balances/<address>` returns coins such as `…ugnot`.
- **Realm source:** the ABCI path `vm/qfile` with the realm path returns the deployed source. Use it to check exported functions and signatures.

## 10.4 Reading Market Data

### `MarketCount()`

Returns the number of markets as a `uint64`. Market IDs run from 1 to this value.

### `MarketJSON(marketID, asOfHeight)`

Returns one market's JSON. Fields include the market ID, collateral token path, creator, creation height, paused flag, the twelve configuration fields, accounting totals (supply, borrow, reserves, cash, available liquidity, total collateral, bad debt), `utilizationWad`, `borrowRateWad`, and an `oracle` object.

`asOfHeight` is supplied by you. The view does not read the chain height. With a height above the market's last accrual, the totals are accrued to that height (`"accrued": true`). With 0, stored values are returned and price usability is `null`.

An unknown market ID makes the query fail with `cribb: unknown market`.

Refresh market data from the realm often. Do not treat it as permanent application state.

## 10.5 Reading User Positions

### `PositionJSON(marketID, user, asOfHeight)`

Returns one account's position in one market:

| Field | Meaning |
|---|---|
| `supplyShares`, `supplyAssets` | Supply shares and their current value in ugnot |
| `borrowShares`, `debtAssets` | Debt shares and the current debt in ugnot (`debtAssets` can be `null`) |
| `collateral` | Deposited collateral, in token base units |
| `priceUsable` | Whether a usable oracle price exists at `asOfHeight` |
| `collateralValue`, `maxAdditionalBorrow`, `healthFactorWad`, `liquidatable`, `liquidationMaxRepay` | Price-dependent values; `null` unless `priceUsable` is true |

Keep these values separate. Shares, assets, collateral, debt and borrowing capacity measure different things, and should not be added into one balance. `healthFactorWad` is in 18-decimal fixed point, where 1.0 is the liquidation boundary.

The realm has no view that lists all positions in a market. To show a user's positions, call `PositionJSON` for each market ID.

## 10.6 Reading Oracle Data

### `OracleJSON(marketID, asOfHeight)`

Returns the market's quorum and every registered reporter's latest observation:

- `marketId`, `asOfHeight`, `minQuorum`.
- `reporters`: a list of objects with `reporter`, `price`, `height` and `fresh`. `fresh` is `null` when `asOfHeight` is 0.

The `oracle` object inside `MarketJSON` gives the market-level state: `hasPrice`, `price`, `priceHeight`, `tripped`, `minQuorum`, `registeredReporters`, `freshReporters`, `usable` and `unusableReason`.

Use `usable` and `unusableReason` to decide whether to present a price as actionable. Prices are in the protocol's scale: ugnot per whole token multiplied by 1,000,000. The realm enforces oracle rules during transactions. The views are for display and monitoring only.

## 10.7 JSON View Interfaces

| Function | Arguments | Returns |
|---|---|---|
| `MarketCount()` | none | `uint64` |
| `MarketJSON(marketID, asOfHeight)` | `uint64`, `uint64` | JSON string |
| `PositionJSON(marketID, user, asOfHeight)` | `uint64`, `address`, `uint64` | JSON string |
| `OracleJSON(marketID, asOfHeight)` | `uint64`, `uint64` | JSON string |
| `PreviewSupplyShares(marketID, assets, asOfHeight)` | `uint64` × 3 | `uint64` shares `Supply` would mint |
| `PreviewWithdrawShares(marketID, assets, asOfHeight)` | `uint64` × 3 | `uint64` shares `Withdraw` would burn |
| `PreviewBorrowShares(marketID, assets, asOfHeight)` | `uint64` × 3 | `uint64` debt shares `Borrow` would create |
| `RealmAddress()` | none | `string`, the address to approve for collateral |
| `Render(path)` | `string` | Markdown overview. It ignores `path` |

The preview functions fail on the same arithmetic errors the engine would. Use them to set `minShares`, `maxShares` and `maxDebtShares`.

### Parsing Requirements

- **Every `uint64` is a quoted decimal string.** Parse it as an exact integer (`BigInt` in JavaScript). Never use floating-point for amounts you send on-chain.
- **`null` means unknown.** It is not zero. Show it as unavailable.
- **Validate required fields and types.** Do not substitute guessed defaults for missing keys. The reference frontend's parsers throw an error such as `View format changed: <field>` when a required key is missing or has the wrong type.
- **Detect schema changes.** If a response no longer matches, fail visibly instead of displaying misleading values.
- **Handle unavailable data.** RPC errors, unknown market IDs and a missing oracle price should each be handled explicitly.
- **Floating point is for display only.** Converting basis points or Wad values to numbers for display is fine, as long as the amounts you send stay exact integers.

## 10.8 Interacting With the Realm

State-changing operations are public realm functions called with a Gno `MsgCall` transaction. Every one takes the realm capability `cur realm` first. The runtime supplies it, so you never pass it.

| Function | Arguments (all as decimal strings unless noted) | Payment |
|---|---|---|
| `CreateMarketSimple` | collateral key (string), then 13 `uint64` values | none |
| `Supply` | `marketID`, `minShares` | attach `ugnot` |
| `Withdraw` | `marketID`, `assets`, `maxShares` | none |
| `DepositCollateral` | `marketID`, `amount` | none |
| `WithdrawCollateral` | `marketID`, `amount` | none |
| `Borrow` | `marketID`, `amount`, `maxDebtShares` | none |
| `Repay` | `marketID` | attach `ugnot` |
| `Liquidate` | `marketID`, `borrower` (address), `minCollateralOut` | attach `ugnot` |
| `SubmitPrice` | `marketID`, `price` | none (reporters only) |

The administrator functions (`AddReporter`, `RemoveReporter`, `PauseMarket`, `UnpauseMarket`, `RecoverOracle`, `ProposeAdmin`, `AcceptAdmin`) are also exported. See the Smart Contract Reference.

`CreateMarket` takes a struct and cannot be called from a wallet. The realm's internal engine functions (`supply`, `borrow` and the rest) are unexported and cannot be called at all.

**Payable functions.** `Supply`, `Repay` and `Liquidate` need exactly one `ugnot` coin and must be called directly by a user. Calls through another realm, or through `maketx run`, are rejected. In a `MsgCall`, the payment goes in the `send` field, for example `5000000ugnot`.

### `MsgCall` shape

The reference frontend sends this through the Adena wallet's `DoContract` call:

| Field | Value |
|---|---|
| Message type | `/vm.m_call` |
| `caller` | The signer's address |
| `send` | `<amount>ugnot` for payable calls, otherwise empty |
| `pkg_path` | The realm path |
| `func` | The function name |
| `args` | An array of strings |

The app's default gas settings are a fee of 1,000,000 ugnot and 30,000,000 gas wanted. Treat these as starting values to adjust.

### Transaction authorization and confirmation

A typical flow is:

1. Connect the wallet and confirm the network.
2. Select the market and collect inputs as exact integers.
3. Compute slippage guards with the preview functions.
4. Request wallet authorization.
5. Submit the transaction and keep its hash.
6. Poll the node's `tx` call until the transaction is found. The app polls every two seconds for up to 60 seconds.
7. Read the execution result. A contract failure is reported in `tx_result.ResponseBase.Error`.
8. Refresh market and position data.

Do not show success because the wallet signed. A signature only means the transaction was submitted. It succeeded only when the chain's execution result has no error. The Adena wallet returns the transaction hash as hexadecimal, while the node's `tx` call expects Base64, so convert it.

If a transaction is not found within the timeout, report it as unconfirmed and tell the user to check before retrying.

## 10.9 GRC20 Integration Requirements

Cribb markets use GRC20 tokens from the Onyx GRC20 registry (`gno.land/r/nt/grc20reg/v0`).

**Collateral key.** A market identifies its collateral by a registry key in the form `gno.land/r/<path>.<SYMBOL>`. The path before the last `.` is the token realm's package path. Characters are limited to letters, digits, `_`, `-`, `/` and `.`, with a maximum length of 256.

**Checks before creating or integrating a market:**

- The token is registered under that key.
- Its decimals match the market's `collateralDecimals` (at most 18).
- It transfers exactly the requested amount, with no transfer fee and no rebasing. Deposits that change the realm's balance by a different amount are rejected.
- It has a usable oracle price from registered reporters.
- Its transfers can succeed. A token that blocks transfers can make collateral withdrawal and liquidation fail.

Registration alone does not make a token valid collateral.

**Approval before deposit.** The realm pulls collateral from the user. Before `DepositCollateral`, the user must approve the realm as spender on the token's own realm. The reference frontend does this in two steps:

1. Read the spender address with `RealmAddress()`.
2. Call `Approve(<RealmAddress()>, amount)` on the token realm. The amount is an `int64`.

This relies on the token realm exposing `Approve(spender, amount)` and `BalanceOf(owner)`, as the upstream `foo20` token does. A token realm that names or shapes these differently cannot be approved from the Cribb app. An insufficient allowance, or too small a balance, fails with `cribb: token allowance granted to the Cribb realm is too small` or `cribb: token balance of the account is too small`.

## 10.10 Building External Applications

Possible integrations include:

### Lending Dashboards

Show markets, supplied liquidity, borrowing, utilization and rates.

### Portfolio Interfaces

Show a user's supply, collateral, debt and health factor across markets.

### Market Analytics

Compare market configurations, liquidity and utilization.

### Risk Monitoring

Track oracle usability, tripped markets, bad debt and positions near liquidation.

### Lending Interfaces

Offer alternative ways to supply, deposit collateral, borrow and repay.

### Liquidation Bots

A liquidator can scan `PositionJSON` for positions with `liquidatable` set to true and call `Liquidate`. Remember that liquidation needs a usable oracle price and a direct user call with an attached coin. The realm has no liquidation preview, so you must work out `minCollateralOut` yourself. The reference frontend sends 0 for it after the user acknowledges the risk.

### Ecosystem Applications

Other realms can call the non-payable functions, but then the calling realm's own address holds the position. Payable functions cannot be reached from another realm.

Rely on the realm's results. Do not rebuild financial logic in your application unless you implement and test the same rules.

## 10.11 Integration Examples

These show the formats the reference frontend uses. They have not been checked against a live Onyx node.

### Discover markets

1. Query `<realm path>.MarketCount()` and read the integer.
2. Read the latest block height from `status`.
3. For each ID from 1 to the count, query `<realm path>.MarketJSON(<id>,<height>)`, then parse the string and its JSON.

### Show a user's position

Query `<realm path>.PositionJSON(1,"<address>",<height>)`. When `priceUsable` is false, show the price-dependent values as unavailable.

### Check oracle health

Query `<realm path>.OracleJSON(1,<height>)`. Compare the number of `fresh` reporters with `minQuorum`, and read `usable` and `unusableReason` in `MarketJSON`.

### Supply GNOT

1. Query `PreviewSupplyShares(<id>,<amount>,<height>)` to get the expected shares.
2. Set `minShares` slightly below that value to allow for the market moving.
3. Send `MsgCall` `Supply` with arguments `<id>` and `<minShares>`, and `send` set to `<amount>ugnot`.
4. Wait for confirmation.

### Deposit collateral and borrow

1. Call `Approve(<RealmAddress()>,<amount>)` on the token realm and wait for confirmation.
2. Send `DepositCollateral` with `<id>` and `<amount>`.
3. Query `PreviewBorrowShares(<id>,<borrowAmount>,<height>)`.
4. Send `Borrow` with `<id>`, `<borrowAmount>` and a `maxDebtShares` slightly above the preview.

## 10.12 Error Handling and Reliability

Handle failures at the network, wallet and protocol levels:

- RPC unavailable, or reporting the wrong chain.
- Wallet missing, locked, on the wrong network, or the user rejecting the request.
- A transaction that is not confirmed in time.
- Unknown market IDs.
- Invalid arguments.
- Protocol errors from the realm.
- Unexpected JSON responses.

Contract failures carry messages that start with `cribb:`. The reference frontend extracts the `cribb: …` text from the error and shows it, with an extra hint where the user can act. Examples:

- `cribb: oracle price is stale` and `cribb: insufficient fresh oracle quorum`: the oracle is not usable.
- `cribb: slippage limit violated`: the guard you set was not met. Nothing changed.
- `cribb: payable functions must be called directly by a user (maketx call)`: the call was routed through another contract.
- `cribb: token transfer failed`: usually a missing token approval or too small a balance.

The Smart Contract Reference lists every message.

Show useful errors without assuming every failure has the same cause. For financial values, never show a guessed balance, and never turn a missing or `null` value into zero.

## 10.13 Future SDK Plans

Cribb's roadmap includes an SDK and better integration tooling, which may cover:

- Typed market-data interfaces.
- Standard position queries.
- Transaction preparation helpers.
- GRC20 integration utilities.
- Oracle data helpers.
- Market discovery tools.
- Developer documentation and examples.

These are planned. There is no official SDK yet. Until one is released, integrate against the realm's exported functions as described here, and check them against the deployed source with `vm/qfile`.

## 10.14 Integration Security Considerations

Applications integrating with Cribb should:

- Check the network and realm path before sending any transaction.
- Treat on-chain state as authoritative, and the realm as the only validator.
- Keep exact integer precision for every amount.
- Check oracle usability, not only that a price exists.
- Never trust frontend calculations as a substitute for protocol validation.
- Handle wallet, RPC and confirmation failures.
- Verify exported functions against the deployed source.
- Test on Onyx before relying on an integration.

Cribb is experimental testnet software and has not undergone an independent security audit.

## 10.15 Summary

Cribb exposes read-only market, position and oracle views and a set of exported lending functions through its Gno.land realm.

Developers can use them to build dashboards, portfolio tools, analytics, liquidation tooling and alternative lending interfaces. The realm remains the authoritative source of protocol state and validation.

An SDK and typed tooling are planned. Until they exist, follow the formats on this page and confirm them on a live node.
