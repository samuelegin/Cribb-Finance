/** Pure: decide what to submit for one market. `rand` is a function returning [0,1). */
export function planPrice({ market, onchain, rand = Math.random, stepMarginBps = 200 }) {
  let target = market.target
  if (market.mode === 'wobble' && market.wobbleBps > 0) {
    const span = BigInt(market.wobbleBps) * 2n + 1n
    const bps = BigInt(Math.floor(rand() * Number(span))) - BigInt(market.wobbleBps) // -wobble..+wobble
    target = target + (target * bps) / 10000n
    if (target < 1n) target = 1n
  }
  // Move toward the target in steps the realm will accept. A jump above maxPriceJumpBps trips the circuit breaker,
  // so a big change (e.g. a crash demo) is walked there over several runs unless the market is tripped or has no price yet.
  let price = target, clamped = false
  if (onchain.hasPrice && !onchain.tripped && onchain.price > 0n) {
    const allowed = BigInt(Math.max(onchain.maxPriceJumpBps - stepMarginBps, 0))
    const maxDelta = (onchain.price * allowed) / 10000n
    if (target > onchain.price + maxDelta) { price = onchain.price + maxDelta; clamped = true }
    else if (target + maxDelta < onchain.price) { price = onchain.price - maxDelta; clamped = true }
  }
  return { price, target, clamped }
}
