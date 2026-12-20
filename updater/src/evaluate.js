// Pure decision logic: no I/O. Throws Reject (fail closed) or returns {action:'submit'|'skip', ...}.
import { Reject, checkFreshness } from './gnoswap.js'
import { parseDecimal, cribbPrice, diffBps, exceedsJump } from './price.js'
import { isFresh, medianOf } from './verify.js'
import { WUGNOT_KEY } from './twap.js'

// `liquidity` is an UNDOCUMENTED field of the GnoSwap API (see README "Liquidity"). It is compared with a
// floor the operator chose after reading liquidityPolicy.evidence; it is never labelled as USD TVL here.
function checkEntry(entry, sourcePath, minLiquidity, cfg, now) {
  if (!entry) throw new Reject('NO_ORACLE_PRICE', sourcePath)
  if (entry.path !== sourcePath) throw new Reject('TOKEN_MISMATCH', sourcePath)
  if (entry.priceGradeType !== 'ORACLE') throw new Reject('GRADE_NOT_ORACLE', String(entry.priceGradeType))
  const usd = parseDecimal(entry.usd)
  if (!usd) throw new Reject('BAD_PRICE', sourcePath)
  const liq = parseDecimal(entry.liquidity)
  if (!liq) throw new Reject('LIQUIDITY_UNAVAILABLE', sourcePath)
  const floor = parseDecimal(minLiquidity)
  if (!floor) throw new Reject('LIQUIDITY_POLICY_MISSING', sourcePath)
  if (liq < floor) throw new Reject('INSUFFICIENT_LIQUIDITY', `${sourcePath} ${entry.liquidity}`)
  const age = checkFreshness(entry, { mode: cfg.freshnessMode, maxSeriesAgeSec: cfg.maxSeriesAgeSec, now })
  return { usd, age, liquidity: entry.liquidity }
}

export function evaluate({ asset, quote, prices, twap, market, oracle, height, reporter, cfg, now }) {
  const onchain = asset.source === 'onchain-twap'
  if (market.id !== asset.marketId || market.path !== asset.tokenKey) throw new Reject('TOKEN_MISMATCH', `market ${asset.marketId} uses ${market.path}`)
  if (market.cfg.collateralDecimals !== BigInt(asset.decimals)) throw new Reject('DECIMALS_MISMATCH')
  // The price formula (price.js) treats the source's USD price as the price of ONE WHOLE token, where whole means
  // 10^sourceDecimals base units, and relies on the realm dividing by 10^collateralDecimals. That only holds when the
  // two decimals are equal. Example of the failure it prevents: wugnot has 0 decimals on Onyx (1 unit = 1 ugnot) while
  // a GNOT-denominated source quotes per 10^6 ugnot, so submitting tokenUsd/gnotUsd*1e12 would overvalue it 10^6 times.
  if (!onchain && asset.sourceDecimals !== asset.decimals) throw new Reject('SOURCE_DECIMALS_MISMATCH', `source ${asset.sourceDecimals} vs on-chain ${asset.decimals}`)
  const mine = oracle.reporters.find(r => r.reporter === reporter)
  if (!mine) throw new Reject('REPORTER_NOT_AUTHORIZED')
  if (BigInt(oracle.reporters.length) < market.oracle.minQuorum) throw new Reject('QUORUM_UNREACHABLE')
  // A market creator picks these. A huge max age would keep a dead price usable, so refuse to price such markets.
  if (market.cfg.maxPriceAgeBlocks > cfg.maxMarketPriceAgeBlocks) throw new Reject('UNSAFE_MARKET_CONFIG', 'maxPriceAgeBlocks too high')
  if (market.cfg.maxPriceJumpBps > cfg.maxMarketJumpBps) throw new Reject('UNSAFE_MARKET_CONFIG', 'maxPriceJumpBps too high')
  // An in-band submission would silently clear the breaker, so a tripped market is left to a human.
  if (market.oracle.tripped) throw new Reject('ORACLE_TRIPPED', 'manual recovery required')

  // The registry is global and the market price is a MEDIAN of all fresh registered reporters, so other
  // reporters' fresh observations change the result of our submission (see REPORTERS.md).
  const others = oracle.reporters.filter(r => r.reporter !== reporter && isFresh(r, height, market.cfg.maxPriceAgeBlocks))
  if (others.length && cfg.requireSoleReporter !== false) {
    throw new Reject('COMPETING_FRESH_REPORTER', others.map(o => `${o.reporter}@${o.height}`).join(','))
  }

  let price, src
  if (onchain) {
    // Native GnoSwap observations (twap.js). The pool must pair wugnot (0 decimals, 1 unit = 1 ugnot) with THIS market's collateral,
    // and the decimals used for the conversion must be the ones the realm enforces on every operation.
    if (!twap) throw new Reject('TWAP_MISSING')
    if (typeof asset.pool?.path !== 'string' || !asset.pool.path.startsWith(`${WUGNOT_KEY}:${asset.tokenKey}:`)) throw new Reject('TOKEN_MISMATCH', 'pool does not pair wugnot with the market collateral')
    if (twap.token1Decimals !== Number(market.cfg.collateralDecimals)) throw new Reject('DECIMALS_MISMATCH', 'twap conversion decimals')
    price = twap.price
    src = { currentLiquidityRaw: twap.currentLiquidity, harmonicMeanLiquidityRaw: twap.harmonicMeanLiquidity, seriesAgeSec: twap.newestAgeSec, twapTick: twap.tick, spotTick: twap.spotTick, observationsInWindow: twap.observationsInWindow }
  } else {
    const t = checkEntry(prices.get(asset.sourcePath), asset.sourcePath, asset.minLiquidity, cfg, now)
    const q = checkEntry(prices.get(quote.sourcePath), quote.sourcePath, quote.minLiquidity, cfg, now)
    price = cribbPrice(t.usd, q.usd)
    src = { liquidityRaw: t.liquidity, seriesAgeSec: t.age }
  }
  if (price === null) throw new Reject('BAD_PRICE', 'out of uint64 range')
  if (price < BigInt(asset.minPrice) || price > BigInt(asset.maxPrice)) throw new Reject('PRICE_OUT_OF_BOUNDS', String(price))
  const prev = market.oracle.hasPrice ? market.oracle.price : null
  if (prev !== null && exceedsJump(price, prev, market.cfg.maxPriceJumpBps)) throw new Reject('PRICE_DEVIATION', `${prev} -> ${price}`)

  // What the aggregate would be if the submission landed now (informational; verified after the real transaction).
  const projectedAggregate = medianOf([price, ...others.map(o => o.price)])
  const info = { price, projectedAggregate, otherFreshReporters: others.length, ...src, priceHeightBefore: market.oracle.priceHeight }
  // Idempotency comes from chain state: our own latest observation decides whether to send again.
  if (mine.price !== null) {
    const age = height - mine.height
    const due = age * 2n >= market.cfg.maxPriceAgeBlocks || age + cfg.runIntervalBlocks >= market.cfg.maxPriceAgeBlocks
    if (!due && diffBps(price, mine.price) < BigInt(asset.minChangeBps)) return { action: 'skip', reason: 'NOT_NEEDED', ...info }
  }
  return { action: 'submit', ...info }
}
