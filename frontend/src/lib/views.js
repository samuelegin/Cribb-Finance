// Strict parsers for the realm's JSON views (r/…/cribb/views.gno). Every uint64 is a quoted decimal
// string (-> BigInt). Missing keys or wrong types THROW; nothing is defaulted or guessed.
const bad = k => { throw new Error(`View format changed: ${k}`) }
const big = (v, k) => { if (v === null) return null; if (typeof v !== 'string' || !/^\d+$/.test(v)) bad(k); return BigInt(v) }
const req = (o, k) => { if (!o || typeof o !== 'object' || !(k in o)) bad(k); return o[k] }
const bool = (v, k) => { if (typeof v !== 'boolean') bad(k); return v }
const boolOrNull = (v, k) => (v === null ? null : bool(v, k))
const str = (v, k) => { if (typeof v !== 'string') bad(k); return v }
const U = (o, k) => { const v = big(req(o, k), k); if (v === null) bad(k); return v }

const CFG = ['ltvBps', 'liquidationThresholdBps', 'liquidationBonusBps', 'baseRateBps', 'slopeLowBps', 'slopeHighBps', 'kinkBps', 'reserveFactorBps', 'collateralDecimals', 'maxPriceAgeBlocks', 'maxPriceJumpBps', 'minDebtAssets']

export function parseMarketView(text) {
  const j = JSON.parse(text)
  const c = req(j, 'config'), o = req(j, 'oracle')
  const cfg = Object.fromEntries(CFG.map(k => [k, U(c, k)]))
  return {
    id: Number(U(j, 'id')), path: str(req(j, 'tokenPath'), 'tokenPath'), creator: str(req(j, 'creator'), 'creator'),
    createdHeight: U(j, 'createdHeight'), paused: bool(req(j, 'paused'), 'paused'), cfg,
    asOfHeight: U(j, 'asOfHeight'), accrued: bool(req(j, 'accrued'), 'accrued'), lastAccrualHeight: U(j, 'lastAccrualHeight'),
    totalSupplyAssets: U(j, 'totalSupplyAssets'), totalSupplyShares: U(j, 'totalSupplyShares'),
    totalBorrowAssets: U(j, 'totalBorrowAssets'), totalBorrowShares: U(j, 'totalBorrowShares'),
    reserves: U(j, 'totalReserves'), cash: U(j, 'cash'), availableLiquidity: U(j, 'availableLiquidity'),
    totalCollateral: U(j, 'totalCollateral'), badDebt: U(j, 'badDebtAssets'), reserveAbsorbed: U(j, 'reserveAbsorbed'),
    utilizationWad: U(j, 'utilizationWad'), borrowRateWad: big(req(j, 'borrowRateWad'), 'borrowRateWad'),
    oracle: {
      hasPrice: bool(req(o, 'hasPrice'), 'hasPrice'), price: big(req(o, 'price'), 'price'), priceHeight: big(req(o, 'priceHeight'), 'priceHeight'),
      tripped: bool(req(o, 'tripped'), 'tripped'), minQuorum: U(o, 'minQuorum'), registeredReporters: U(o, 'registeredReporters'),
      freshReporters: big(req(o, 'freshReporters'), 'freshReporters'), usable: boolOrNull(req(o, 'usable'), 'usable'),
      unusableReason: req(o, 'unusableReason') === null ? null : str(o.unusableReason, 'unusableReason'),
    },
  }
}

export function parsePositionView(text) {
  const j = JSON.parse(text)
  return {
    marketId: Number(U(j, 'marketId')), user: str(req(j, 'user'), 'user'), asOfHeight: U(j, 'asOfHeight'), accrued: bool(req(j, 'accrued'), 'accrued'),
    supplyShares: U(j, 'supplyShares'), supplyAssets: U(j, 'supplyAssets'), borrowShares: U(j, 'borrowShares'),
    debtAssets: big(req(j, 'debtAssets'), 'debtAssets'), collateral: U(j, 'collateral'), priceUsable: bool(req(j, 'priceUsable'), 'priceUsable'),
    collateralValue: big(req(j, 'collateralValue'), 'collateralValue'), maxAdditionalBorrow: big(req(j, 'maxAdditionalBorrow'), 'maxAdditionalBorrow'),
    healthFactorWad: big(req(j, 'healthFactorWad'), 'healthFactorWad'), liquidatable: boolOrNull(req(j, 'liquidatable'), 'liquidatable'),
    liquidationMaxRepay: big(req(j, 'liquidationMaxRepay'), 'liquidationMaxRepay'),
  }
}

export function parseOracleView(text) {
  const j = JSON.parse(text)
  const rs = req(j, 'reporters')
  if (!Array.isArray(rs)) bad('reporters')
  return {
    marketId: Number(U(j, 'marketId')), asOfHeight: U(j, 'asOfHeight'), minQuorum: U(j, 'minQuorum'),
    reporters: rs.map(r => ({ reporter: str(req(r, 'reporter'), 'reporter'), price: big(req(r, 'price'), 'price'), height: big(req(r, 'height'), 'height'), fresh: boolOrNull(req(r, 'fresh'), 'fresh') })),
  }
}

// Wad (1e18) and bps helpers. Numbers here are for DISPLAY only; amounts sent on-chain stay BigInt.
export const bpsToFrac = b => Number(b) / 10000
export const wadToNumber = w => (w == null ? null : Number(w) / 1e18)

// Fields the existing UI reads (fractions, not bps). Only set when the realm reported them.
export function toUi(v) {
  const c = v.cfg
  return {
    id: v.id, path: v.path, sym: symbolOf(v.path), paused: v.paused, tripped: v.oracle.tripped, hasPrice: v.oracle.hasPrice,
    oracleUsable: v.oracle.usable, price: v.oracle.price,
    totalSupplyAssets: v.totalSupplyAssets, totalBorrowAssets: v.totalBorrowAssets, reserves: v.reserves, cash: v.cash, badDebt: v.badDebt,
    totalSupplyShares: v.totalSupplyShares, totalBorrowShares: v.totalBorrowShares, totalCollateral: v.totalCollateral,
    ltv: bpsToFrac(c.ltvBps), liq: bpsToFrac(c.liquidationThresholdBps), bonus: bpsToFrac(c.liquidationBonusBps),
    base: bpsToFrac(c.baseRateBps), sl: bpsToFrac(c.slopeLowBps), sh: bpsToFrac(c.slopeHighBps), kink: bpsToFrac(c.kinkBps),
    dec: Number(c.collateralDecimals), borrowAprWad: v.borrowRateWad, detail: v,
  }
}
// Registry key "gno.land/r/path.SYMBOL" -> SYMBOL (upper-cased); falls back to the last path element.
export const symbolOf = key => { const i = key.lastIndexOf('.'), j = key.lastIndexOf('/'); return (i > j ? key.slice(i + 1) : key.slice(j + 1)).toUpperCase() }
