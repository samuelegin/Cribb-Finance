# Controlled oracle (demo)

A small cron job that posts **prices you choose** to the Cribb realm through the normal `SubmitPrice` reporter path. It exists so the demo has a predictable, always-fresh price. It is **not** a market oracle and must never back real funds.

The original GnoSwap TWAP updater in `../updater/` is untouched and idle. This service reuses its RPC reader and signer (`updater/src/chain.js`, `signer.js`), so `npm ci --prefix updater` is the only install step.

## How it works

Each run (every 5 minutes on Railway):

1. Reads the market from Onyx (price, jump limit, tripped flag).
2. Builds the price from `prices.json` (or the `PRICES_JSON` env var).
3. Moves toward your target in steps smaller than the market's jump limit, so a big change never trips the circuit breaker. A crash demo, for example, walks down over several runs.
4. Sends `SubmitPrice(marketId, price)` and confirms the result on-chain.

Prices are exact integers. `priceGnot` is the price of one whole token in GNOT (for a 0-decimal token like WUGNOT, one whole token is 1 ugnot, so 0.000001); the realm price is `priceGnot × 10^12`.

## Prices

`prices.json`:

```json
{ "markets": [ { "marketId": 1, "symbol": "WUGNOT", "priceGnot": "0.000001", "mode": "fixed" } ] }
```

- `mode: "fixed"` publishes exactly `priceGnot`.
- `mode: "wobble"` adds a random ±`wobbleBps` (max 500) each run so the UI looks live.
- To change a price during the demo without redeploying, set `PRICES_JSON` in Railway to the same JSON. The next run picks it up.

## One-time on-chain setup

Do this once with the admin key (the namespace address). Create a **new** wallet for the reporter and keep it separate from the admin key.

1. `AddReporter(<new reporter address>)`
2. `RemoveReporter(<old reporter, if any>)`. The market price is the **median of all fresh registered reporters**, so any other active reporter would pull the price off your target.
3. Markets must have `minOracleQuorum = 1`. A market created with a higher quorum will never get a price from one reporter.
4. Fund the reporter address with a little testnet GNOT for gas.
5. Check that the market's `maxPriceAgeBlocks` covers at least 5 minutes of blocks; otherwise the price goes stale between runs.

If the circuit breaker is tripped, the admin calls `RecoverOracle(marketId)`.

## Railway

`railway.json` in the repo root already points at this service: start command `node controlled-oracle/src/index.js`, cron `*/5 * * * *`.

| Variable | Value |
|---|---|
| `CHAIN_ID` | `onyx-1` |
| `RPC_URL` | `https://rpc.onyx.testnets.gno.land:443` |
| `REALM` | `gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb` |
| `REPORTER_ADDRESS` | the new reporter's `g1…` address |
| `REPORTER_MNEMONIC` | the new reporter's mnemonic (Railway secret, never committed) |
| `GAS_WANTED` | measure with `gnokey … -simulate only` |
| `GAS_FEE_UGNOT` | current Onyx minimum gas price × gas |
| `DRY_RUN` | `true` first; `false` to send transactions |
| `PRICES_JSON` | optional price override |

Optional: `MAX_DEPOSIT_UGNOT` (default 1000000, the storage-deposit cap), `STEP_MARGIN_BPS` (default 200), `MAX_BLOCK_AGE_SECONDS` (120), `RUN_TIMEOUT_SECONDS` (120).

Start with `DRY_RUN=true` and read the logs: each line shows the price it would send. Then switch to `false`.

## Run locally

```bash
npm ci --prefix updater
npm run oracle:test        # 8 tests
DRY_RUN=true CHAIN_ID=onyx-1 RPC_URL=… REALM=… REPORTER_ADDRESS=… GAS_WANTED=1 GAS_FEE_UGNOT=1 npm run oracle
```

## Safety

- Testnet only: `CHAIN_ID` must be `onyx-1` or `dev`.
- `DRY_RUN` is on unless it is exactly `false`.
- Transactions are sequential and never retried.
- Whoever holds the reporter key sets every price. That is the point of the demo and the reason it is not production-safe.
