// Exact integer price math. No floating point ever touches a submitted price.
const FRAC = 30
export const MAX_U64 = 18446744073709551615n

/** "0.0376..." -> BigInt scaled by 1e30 (extra digits truncated). Rejects sign, exponent, empty, zero. */
export function parseDecimal(s) {
  if (typeof s !== 'string' || s.length > 200 || !/^\d+(\.\d+)?$/.test(s)) return null
  const [i, f = ''] = s.split('.')
  const v = BigInt(i + f.slice(0, FRAC).padEnd(FRAC, '0'))
  return v > 0n ? v : null
}

/** Cribb price = ugnot per WHOLE token * PriceScale(1e6) = (tokenUsd / gnotUsd) * 1e6 * 1e6, rounded down.
 *  Token decimals are NOT part of this formula; the realm divides by 10^decimals itself. */
export function cribbPrice(tokenUsd, gnotUsd) {
  const p = (tokenUsd * 10n ** 12n) / gnotUsd
  return p > 0n && p <= MAX_U64 ? p : null
}

export const diffBps = (a, b) => ((a > b ? a - b : b - a) * 10000n) / b
// Same rule as pcribb.ValidatePrice: maxDelta rounds down.
export const exceedsJump = (next, prev, bps) => (next > prev ? next - prev : prev - next) > (prev * bps) / 10000n
