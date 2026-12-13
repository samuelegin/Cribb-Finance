// A realm's address is a pure function of its package path: bech32("g", sha256("pkgPath:" + path)[:20]).
// The app uses this only as a CROSS-CHECK against the RealmAddress view of the deployed realm (and the configured
// address, if any) before it asks a user to approve a token transfer to that address. It is never trusted on its own.
const CH = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
const polymod = v => { const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]; let c = 1
  for (const x of v) { const b = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ x; for (let i = 0; i < 5; i++) if ((b >>> i) & 1) c ^= G[i] } return c >>> 0 }
const hrpExpand = h => [...[...h].map(c => c.charCodeAt(0) >> 5), 0, ...[...h].map(c => c.charCodeAt(0) & 31)]
function to5(bytes) { let acc = 0, bits = 0; const r = []
  for (const b of bytes) { acc = (acc << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; r.push((acc >> bits) & 31); acc &= (1 << bits) - 1 } }
  if (bits) r.push((acc << (5 - bits)) & 31); return r }
export function bech32(hrp, bytes) {
  const d = to5(bytes), p = polymod([...hrpExpand(hrp), ...d, 0, 0, 0, 0, 0, 0]) ^ 1
  return hrp + '1' + [...d, ...[0, 1, 2, 3, 4, 5].map(i => (p >>> (5 * (5 - i))) & 31)].map(x => CH[x]).join('')
}
export async function deriveRealmAddress(pkgPath) {
  const h = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode('pkgPath:' + pkgPath)))
  return bech32('g', h.slice(0, 20))
}
