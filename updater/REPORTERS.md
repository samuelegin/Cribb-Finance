# Reporter architecture on Onyx: exact implications (read before registering anything)

Source of truth: `contracts/r/g1faxqz4…/cribb/oracle.gno`, `views.gno`, `engine.gno`. Nothing here was run against Onyx.

## What the contract does
1. **One global registry.** `AddReporter`/`RemoveReporter` are admin-only and apply to every market (max 32).
2. **One observation per (market, reporter).** `SubmitPrice(marketID, price)` overwrites only the caller's own observation and stamps it with the real block height.
3. **The market price is a MEDIAN, not the latest price.** On each submission the realm takes the prices of all *currently registered* reporters whose observation is fresh (`height <= now` and `now - height <= maxPriceAgeBlocks`, price != 0). If their count is below the market's `minQuorum`, nothing is aggregated. Otherwise the median is taken (even count: `a + (b-a)/2`, rounded down) and checked against the last accepted price. A jump beyond `maxPriceJumpBps` **trips** the breaker: the old price is kept but unusable, and `SubmitPrice` still returns normally (no error).
4. **Usable** (`oraclePrice`, gate for Borrow, WithdrawCollateral, Liquidate): has a price, not tripped, price age <= max age, and fresh reporters >= quorum.
5. `SubmitPrice` rejects attached coins and non-registered callers.

## Consequences
- **Quorum 1 does not mean one reporter.** It means at least one fresh reporter. With two fresh reporters the price is their midpoint; with three it is the middle one. Our updater's price can be outvoted.
- **The admin wallet is a registered reporter** (previous deployment). Any other registered reporter, including the admin, can submit at any time to any market and move the median. A stale admin observation is harmless; a fresh one is not.
- **Registration is global.** Registering the updater makes it a reporter for *every* market, and it can submit for any market ID. Its key is therefore a price-setting key for all markets, not only GNS.
- **`RemoveReporter` does not delete the observation.** It stays in storage, is ignored while the address is unregistered, and **counts again if the address is re-added while still fresh**. `OracleJSON` only lists registered reporters, so a removed reporter's leftover observation cannot be seen with the existing views.
- **Removing the updater is the only existing kill switch for its price**, and it is global. With quorum 1 and no other fresh reporter the market becomes unusable (`quorum`) immediately; with other fresh reporters it silently falls back to them. `PauseMarket` does not stop an oracle price from being used for liquidation and does not replace this.
- **Thin quorum DoS:** with 2 fresh reporters, one honest and one wrong, the midpoint exceeds the jump band and trips the breaker.
- **No on-chain getter for the current admin.** Assume the hard-coded namespace owner unless `ProposeAdmin`/`AcceptAdmin` was used; confirm from transaction history.

## Recommendation for the initial demo
- One **dedicated reporter account** for the updater. Never the admin key; the two keys are separate and the updater key lives only in the Railway secret.
- **Quorum 1.**
- **No competing fresh observations**: before enabling, confirm the admin's (and any other) observation for the market is stale, and do not submit manually while the updater runs. The updater enforces this: with `REQUIRE_SOLE_REPORTER=true` (default) it refuses to send while another registered reporter has a fresh observation, and after every transaction it re-derives the aggregate with the contract's rules and reports `CONFIRMED` only if the market price equals both that value and the intended price.
- Do **not** remove existing reporters or change Onyx state as part of this review. If the admin deliberately keeps its registration, treat it as a standing risk and keep its observation stale.

## Read-only queries (nothing below signs or broadcasts)
```bash
RPC=https://rpc.onyx.testnets.gno.land:443
REALM=gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb
H=$(curl -s $RPC/status | jq -r .result.sync_info.latest_block_height)      # current height; use it as asOfHeight (0 disables freshness flags)
```
| Question | Query |
|---|---|
| Chain, height, block time | `curl -s $RPC/status \| jq '.result.node_info.network, .result.sync_info'` |
| How many markets | `gnokey query vm/qeval -remote $RPC -data "$REALM.MarketCount()"` |
| Market config, price, tripped, usable, `registeredReporters`, `freshReporters` | `gnokey query vm/qeval -remote $RPC -data "$REALM.MarketJSON(<id>, $H)"` |
| **Full reporter registry + every reporter's observation + freshness for market `<id>`** | `gnokey query vm/qeval -remote $RPC -data "$REALM.OracleJSON(<id>, $H)"` |
| Is address X registered? | look for it in the `reporters` array above (no dedicated getter; needs at least one market to exist) |
| Realm address (allowance spender) | `gnokey query vm/qeval -remote $RPC -data "$REALM.RealmAddress()"` |
| Reporter account exists, sequence, balance | `gnokey query auth/accounts/<addr> -remote $RPC` and `gnokey query bank/balances/<addr> -remote $RPC` |
| Current minimum gas price | `gnokey query auth/gasprice -remote $RPC` |
| Registered GRC20 tokens (find the exact key) | `gnokey query vm/qrender -remote $RPC -data "gno.land/r/nt/grc20reg/v0:"` |
| Token known to the registry (nil = unknown) | `gnokey query vm/qeval -remote $RPC -data 'gno.land/r/nt/grc20reg/v0.Get("<realm path>.<SYMBOL>")'` |
| Token decimals as the market sees them | `MarketJSON(...).config.collateralDecimals` (the realm refuses to create a market whose decimals differ from the token's) |

Interpretation checklist for `OracleJSON(<id>, $H)`: every entry with `"fresh":true` other than the updater's address is a **competing reporter**; `"fresh":null` with `price:null` means registered but never submitted. `qeval` output envelope has not been confirmed against a live Onyx node (see report).

## Manual steps to prepare the dedicated reporter (run by the owner, none were run)
1. Generate a **new** key offline or in a fresh keystore (`gnokey add updater-reporter`); never reuse the admin key or its mnemonic. Record only the `g1…` address.
2. Run the read-only table above; save the outputs. Confirm no fresh competing observation for the market and that `maxPriceAgeBlocks`/`maxPriceJumpBps` are within the updater limits.
3. Fund the reporter from the Onyx faucet with a small, capped amount (see README "Gas budget"); verify with `bank/balances`.
4. Rehearse the admin call without sending: `gnokey maketx call -pkgpath $REALM -func AddReporter -args <reporter addr> -gas-wanted … -gas-fee … -simulate only <admin key>` and read the result. Only after explicit approval run it for real with the **admin** key.
5. Re-run `OracleJSON` and confirm the reporter appears with `price:null`.
6. Put `REPORTER_ADDRESS` and the sealed `REPORTER_MNEMONIC` into the Railway service, keep `DRY_RUN=true`, deploy, read the logs for at least one week of dry-run cycles.
7. Only then, with written approval, `DRY_RUN=false`. Keep the removal command ready: `RemoveReporter(<reporter addr>)` with the admin key.
