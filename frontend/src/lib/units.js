// Exact decimal <-> integer base-unit conversion. No floating point is ever used for amounts sent on-chain.
export function parseUnits(str, decimals) {
  const s = String(str ?? '').trim()
  if (!/^\d*\.?\d*$/.test(s) || s === '' || s === '.') return null
  const [i, f = ''] = s.split('.')
  if (f.length > decimals) return null // refuse silent rounding
  return BigInt(i || '0') * 10n ** BigInt(decimals) + BigInt((f + '0'.repeat(decimals)).slice(0, decimals) || '0')
}
export function formatUnits(v, decimals, maxFrac = 4) {
  if (v == null) return '—'
  const b = BigInt(v), neg = b < 0n, a = neg ? -b : b, d = 10n ** BigInt(decimals)
  let f = (a % d).toString().padStart(decimals, '0').slice(0, maxFrac).replace(/0+$/, '')
  const i = (a / d).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${neg ? '-' : ''}${i}${f ? '.' + f : ''}`
}
