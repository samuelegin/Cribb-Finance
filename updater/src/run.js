import { Reject, parsePrices, API_URL } from './gnoswap.js'
import { evaluate } from './evaluate.js'
import { getJson } from './chain.js'
import { verifyAggregate } from './verify.js'
import { evaluateTwap } from './twap.js'
import { assertMayBroadcast } from './authorize.js'

export const REFERENCE_DISCLOSURE = 'Mainnet reference price — not Onyx-native market pricing.'

/** One pass over all enabled assets, strictly sequential (so never two transactions in flight). */
export async function run({ cfg, chain, signer, http, log, now = Date.now, apiUrl = API_URL }) {
  const sum = { checked: 0, accepted: 0, submitted: 0, confirmed: 0, skipped: 0, errors: 0 }
  const status = await chain.status()
  if (status.chainId !== cfg.chainId) throw new Reject('WRONG_CHAIN', status.chainId)
  if (now() - status.blockTime > cfg.maxBlockAgeSec * 1000) throw new Reject('CHAIN_STALLED')
  // The mainnet-reference API is only contacted when an API-priced asset is enabled; on-chain TWAP assets never need it.
  const apiAssets = cfg.assets.filter(a => a.source !== 'onchain-twap')
  const prices = apiAssets.length ? parsePrices(await getJson(apiUrl, {}, http)) : new Map()
  const reporter = cfg.reporter

  for (const asset of cfg.assets) {
    sum.checked++
    const onchain = asset.source === 'onchain-twap'
    const base = { marketId: asset.marketId, token: asset.tokenKey, source: onchain ? 'gnoswap-onchain-twap' : 'gnoswap-twap', referenceOnly: !onchain, grade: onchain ? null : prices.get(asset.sourcePath)?.priceGradeType ?? null }
    try {
      const { height, blockTime } = await chain.status()
      const [market, oracle] = [await chain.market(asset.marketId, height), await chain.oracle(asset.marketId, height)]
      let twap = null
      if (onchain) {
        const pl = asset.pool
        // Chain time, not the local clock, so coverage is judged against the same clock the pool realm uses.
        const snap = await chain.poolSnapshot(pl, { nowSec: Math.floor(blockTime / 1000), lookbackSec: pl.lookbackSec })
        twap = evaluateTwap(snap, { lookbackSec: pl.lookbackSec, maxNewestAgeSec: pl.maxNewestAgeSec, minPoolLiquidity: BigInt(pl.minPoolLiquidity), minHarmonicMeanLiquidity: BigInt(pl.minHarmonicMeanLiquidity), maxSpotDivergenceTicks: pl.maxSpotDivergenceTicks, token1Decimals: Number(market.cfg.collateralDecimals) })
      }
      const d = evaluate({ asset, quote: cfg.quote, prices, twap, market, oracle, height, reporter, cfg, now: now() })
      sum.accepted++
      if (d.action === 'skip' || cfg.dryRun) {
        sum.skipped++
        log({ ...base, ...d, status: cfg.dryRun && d.action === 'submit' ? 'DRY_RUN' : 'SKIPPED' })
        continue
      }
      let tx = null, txError = null
      assertMayBroadcast(cfg) // last gate before a transaction: throws on mainnet without explicit authorization
      sum.submitted++
      try { tx = await signer.submitPrice(asset.marketId, d.price) } catch (e) { txError = String(e?.message).slice(0, 200) }
      // Whatever the client said, chain state is the truth (a timed-out broadcast may still have landed).
      const after = await chain.status()
      const seen = (await chain.oracle(asset.marketId, after.height)).reporters.find(r => r.reporter === reporter)
      if (!seen || seen.price !== d.price || seen.height === null || seen.height < height) throw new Reject('TX_NOT_CONFIRMED', txError || 'observation not on chain')
      // The market price is the MEDIAN of all fresh registered reporters, not our price: re-derive it with the
      // contract's rules at the height of our transaction and compare it with what the market reports.
      const oracleAtTx = await chain.oracle(asset.marketId, seen.height)
      const m = await chain.market(asset.marketId, after.height)
      const v = verifyAggregate({ reporter, intended: d.price, sentFromHeight: height, oracle: oracleAtTx, market: m })
      if (!v.ok) throw new Reject(v.code, v.detail)
      sum.confirmed++
      d.aggregate = v.aggregate; d.freshReporters = v.freshReporters; d.txHeight = v.height
      log({ ...base, ...d, status: 'CONFIRMED', txHash: tx?.hash ?? null })
    } catch (e) {
      sum.errors++
      log({ ...base, status: 'UNHEALTHY', reason: e.code || 'INTERNAL', detail: String(e.message).slice(0, 200) })
    }
  }
  return sum
}
