// Test-only simulator of the realm's oracle. A direct port of contracts/r/.../cribb/oracle.gno
// (submitPrice, freshPrices, medianOf, oraclePrice) and the OracleJSON/MarketJSON view shapes.
// It deliberately does NOT import src/verify.js, so the verifier is checked against independent logic.
export class Sim {
  constructor({ reporters, maxAge = 600n, jumpBps = 1000n, quorum = 1n, path, decimals = 6n, height = 1000n, blockTime }) {
    this.registry = new Set(reporters)
    this.obs = new Map()            // reporter -> {price, height}; survives RemoveReporter, like the contract
    this.cfg = { maxAge, jumpBps }
    this.quorum = quorum; this.path = path; this.decimals = decimals
    this.height = height; this.blockTime = blockTime
    this.hasPrice = false; this.price = 0n; this.priceHeight = 0n; this.tripped = false
    this.sent = []
  }
  advance(n = 1n) { this.height += BigInt(n) }
  removeReporter(r) { this.registry.delete(r) }
  addReporter(r) { this.registry.add(r) }
  setObservation(r, price, height = this.height) { this.obs.set(r, { price, height }) }
  fresh(now) {
    const out = []
    for (const r of [...this.registry].sort()) {
      const o = this.obs.get(r)
      if (!o || o.price === 0n || o.height > now || now - o.height > this.cfg.maxAge) continue
      out.push(o.price)
    }
    return out
  }
  static median(vals) {
    const v = [...vals]
    for (let i = 1; i < v.length; i++) { const x = v[i]; let j = i - 1; while (j >= 0 && v[j] > x) { v[j + 1] = v[j]; j-- } v[j + 1] = x }
    const n = v.length
    if (n % 2 === 1) return v[(n - 1) / 2]
    const a = v[n / 2 - 1], b = v[n / 2]
    return a + (b - a) / 2n
  }
  /** SubmitPrice(marketID, price) as `caller` in a new block. */
  submit(caller, price) {
    if (!this.registry.has(caller)) throw new Error('cribb: not a reporter')
    this.advance(1n)
    this.obs.set(caller, { price, height: this.height })
    const prices = this.fresh(this.height)
    if (BigInt(prices.length) < this.quorum) return false
    const next = Sim.median(prices)
    if (this.hasPrice) {
      const maxDelta = (this.price * this.cfg.jumpBps) / 10000n
      const diff = next >= this.price ? next - this.price : this.price - next
      if (diff > maxDelta) { this.tripped = true; return false }
    }
    this.price = next; this.priceHeight = this.height; this.hasPrice = true; this.tripped = false
    return true
  }
  usable(now) {
    if (!this.hasPrice || this.price === 0n || this.tripped) return [false, this.tripped ? 'cribb: oracle is tripped' : 'cribb: no oracle price']
    if (now < this.priceHeight || now - this.priceHeight > this.cfg.maxAge) return [false, 'cribb: oracle price is stale']
    if (BigInt(this.fresh(now).length) < this.quorum) return [false, 'cribb: oracle quorum not reached']
    return [true, null]
  }
  oracleView(asOf) {
    return {
      marketId: 1, asOfHeight: asOf, minQuorum: this.quorum,
      reporters: [...this.registry].sort().map(r => {
        const o = this.obs.get(r)
        const fresh = o ? (asOf > 0n ? o.price !== 0n && o.height <= asOf && asOf - o.height <= this.cfg.maxAge : null) : null
        return { reporter: r, price: o ? o.price : null, height: o ? o.height : null, fresh }
      }),
    }
  }
  marketView(asOf) {
    const [usable, reason] = this.usable(asOf)
    return {
      id: 1, path: this.path, cfg: { collateralDecimals: this.decimals, maxPriceAgeBlocks: this.cfg.maxAge, maxPriceJumpBps: this.cfg.jumpBps },
      oracle: { hasPrice: this.hasPrice, price: this.hasPrice ? this.price : null, priceHeight: this.hasPrice ? this.priceHeight : null, tripped: this.tripped, minQuorum: this.quorum, registeredReporters: BigInt(this.registry.size), freshReporters: BigInt(this.fresh(asOf).length), usable, unusableReason: reason },
    }
  }
  chain() {
    return {
      status: async () => ({ chainId: 'dev', height: this.height, blockTime: this.blockTime }),
      market: async (_id, h) => this.marketView(h),
      oracle: async (_id, h) => this.oracleView(h),
    }
  }
}
