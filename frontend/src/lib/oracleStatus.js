// On-chain state only. "Healthy" requires the realm's own usability gate; a historical price is not enough.
export function oracleStatus(m) {
  if (m.tripped) return 'Tripped'
  if (!m.hasPrice) return 'Unavailable'
  if (m.oracleUsable === true) return 'Healthy'
  const reason = m.detail?.oracle?.unusableReason || ''
  if (/stale|quorum/.test(reason)) return 'Stale'
  return m.oracleUsable === false ? 'Unavailable' : 'Unchecked'
}
