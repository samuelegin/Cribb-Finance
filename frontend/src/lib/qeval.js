// Pure parsers for `vm/qeval` output (no imports, usable in node tests).
// Gno qeval prints a typed value: `("text" string)` or `(123 uint64)`.
// UNVERIFIED against a live Onyx node: the format below comes from Gno documentation and from the
// way the existing Render parser has been written; fixtures in tests/fixtures hold the VALUE the realm
// returns (captured from the Gno test VM), wrapped here in the documented qeval envelope.
export function parseQevalString(raw) {
  const m = String(raw).match(/^\(([\s\S]*) string\)\s*$/)
  if (!m) throw new Error('Unexpected qeval output')
  return JSON.parse(m[1])
}
export function parseQevalInt(raw) {
  const m = String(raw).match(/^\((-?\d+) u?int\d*\)/)
  if (!m) throw new Error('Unexpected qeval output')
  return BigInt(m[1])
}
// Typed arguments for a qeval expression. uint64 parameters need numeric literals (a quoted string
// is a type error for a uint64 parameter); address and string parameters take string literals.
export function fmtArg(kind, v) {
  if (kind === 'u64') {
    const s = typeof v === 'bigint' ? v.toString() : String(v)
    if (!/^(0|[1-9]\d*)$/.test(s) || BigInt(s) > 18446744073709551615n) throw new Error('Invalid uint64 argument')
    return s
  }
  if (kind === 'addr') {
    if (!/^g1[0-9a-z]{38}$/.test(String(v))) throw new Error('Invalid address argument')
    return JSON.stringify(String(v))
  }
  if (kind === 'string') return JSON.stringify(String(v))
  throw new Error('Unknown argument kind ' + kind)
}
