// Pure post-transaction verification. No I/O.
//
// Mirrors contracts/r/.../cribb/oracle.gno EXACTLY (freshPrices, medianOf, submitPrice, oraclePrice):
//   fresh      = registered reporter && obs.price != 0 && obs.height <= now && now - obs.height <= maxAge
//   aggregate  = median of fresh prices (even count: a + (b - a) / 2, integer division, a <= b)
//   updated    = fresh count >= minQuorum && the median passed the jump check (otherwise: no update, maybe tripped)
// `now` for a submission is the height of the submitting transaction. That height is stored as the
// observation height of the submitting reporter, so it is read back from chain state, never guessed.

/** Median with the contract's rounding. `vals` is a non-empty array of BigInt. */
export function medianOf(vals) {
  if (!vals.length) throw new Error('medianOf: empty')
  const v = [...vals].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const n = v.length
  if (n % 2 === 1) return v[(n - 1) / 2]
  const a = v[n / 2 - 1], b = v[n / 2]
  return a + (b - a) / 2n
}

/** Same predicate as freshPrices() in oracle.gno. */
export const isFresh = (obs, now, maxAge) =>
  obs.price !== null && obs.price !== undefined && obs.price !== 0n &&
  obs.height !== null && obs.height !== undefined && obs.height <= now && now - obs.height <= maxAge

/**
 * Which observations the contract counts at height `now`.
 * @param observations [{reporter, price: bigint|null, height: bigint|null}]
 * @param authorized   Set of currently registered reporter addresses. Anything else is ignored,
 *                     exactly as the contract ignores removed reporters' leftover observations.
 */
export function expectedAggregate({ observations, authorized, now, maxAge, minQuorum }) {
  const fresh = observations.filter(o => authorized.has(o.reporter) && isFresh(o, now, maxAge))
  const quorumMet = BigInt(fresh.length) >= minQuorum
  return { fresh, count: fresh.length, quorumMet, median: fresh.length ? medianOf(fresh.map(o => o.price)) : null }
}

const fail = (code, detail, extra = {}) => ({ ok: false, code, detail, ...extra })

/**
 * Decide whether the market's aggregate price is what the contract's own rules imply AND what we intended.
 * @param reporter     our reporter address
 * @param intended     BigInt price we submitted
 * @param sentFromHeight  chain height read before sending; our observation must be at or above it
 * @param oracle       OracleJSON read with asOfHeight == our observation height (the contract's own fresh flags)
 * @param market       MarketJSON read after the transaction (price, priceHeight, tripped, usable, config)
 * Returns {ok:true, code:'CONFIRMED', ...details} or {ok:false, code, detail}.
 */
export function verifyAggregate({ reporter, intended, sentFromHeight, oracle, market }) {
  const mine = oracle.reporters.find(r => r.reporter === reporter)
  if (!mine || mine.price !== intended || mine.height === null || mine.height < sentFromHeight) {
    return fail('TX_NOT_CONFIRMED', 'our observation is not on chain at the submitted price')
  }
  const H = mine.height
  if (oracle.asOfHeight !== H) return fail('INTERNAL', `oracle read at ${oracle.asOfHeight}, expected ${H}`)

  // OracleJSON lists exactly the registered reporters; unregistered observations are invisible and uncounted.
  const authorized = new Set(oracle.reporters.map(r => r.reporter))
  const maxAge = market.cfg.maxPriceAgeBlocks
  const quorum = market.oracle.minQuorum

  // A later observation (or aggregate) means the state at height H can no longer be reconstructed.
  const later = oracle.reporters.filter(r => r.height !== null && r.height > H).map(r => r.reporter)
  if (later.length || (market.oracle.priceHeight !== null && market.oracle.priceHeight > H)) {
    return fail('STATE_MOVED', `newer observations or aggregate after height ${H}`, { later })
  }

  const exp = expectedAggregate({ observations: oracle.reporters, authorized, now: H, maxAge, minQuorum: quorum })

  // Cross-check our freshness rule against the contract's own flags at the same height.
  // OracleJSON reports fresh=null for a registered reporter that never submitted: that means "not fresh".
  for (const r of oracle.reporters) {
    const mineFresh = isFresh(r, H, maxAge)
    const noObs = r.price === null && r.height === null
    const theirs = r.fresh === null && noObs ? false : r.fresh
    if (theirs !== mineFresh) return fail('FRESHNESS_DISAGREEMENT', `${r.reporter}: contract=${r.fresh} local=${mineFresh}`)
  }

  const info = { height: H, freshReporters: exp.count, expectedAggregate: exp.median, submitted: intended, aggregate: market.oracle.price, quorum }
  if (!exp.quorumMet) return fail('QUORUM_NOT_MET', `${exp.count} fresh reporter(s), quorum ${quorum}`, info)
  if (market.oracle.tripped) return fail('ORACLE_TRIPPED', 'aggregate rejected by the jump limit; manual recovery required', info)
  if (!market.oracle.hasPrice || market.oracle.priceHeight !== H) {
    return fail('AGGREGATE_NOT_UPDATED', `market price height ${market.oracle.priceHeight}, expected ${H}`, info)
  }
  if (market.oracle.price !== exp.median) {
    return fail('AGGREGATE_MISMATCH', `market ${market.oracle.price}, contract rules give ${exp.median}`, info)
  }
  if (market.oracle.usable !== true) return fail('ORACLE_NOT_USABLE_AFTER_TX', market.oracle.unusableReason || 'not usable', info)

  // The market is internally consistent. Is it the price we meant? With competing fresh reporters it may not be.
  if (market.oracle.price !== intended) {
    const others = exp.fresh.filter(o => o.reporter !== reporter).map(o => ({ reporter: o.reporter, price: o.price }))
    return fail('AGGREGATE_DIVERGES_FROM_INTENDED', `market ${market.oracle.price} != submitted ${intended}`, { ...info, others })
  }
  return { ok: true, code: 'CONFIRMED', ...info }
}
