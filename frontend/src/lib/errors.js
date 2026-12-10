// Realm panics carry the realm's own message ("cribb: …", from tokens.gno / grc20_adapter.gno / pure package Errors).
// We surface that text verbatim (it is already user-readable) and add a hint for the ones users can act on.
const HINTS = {
  'cribb: GRC20 registry adapter is not verified/implemented': 'This realm build has no GRC20 resolver wired in (a Stage A build). Collateral operations fail closed; a Stage B realm resolves tokens through the GRC20 registry.',
  'cribb: token transfer failed': 'The token refused the transfer. For a deposit: check that you approved the Cribb realm address for at least this amount on the token realm, and that your token balance covers it.',
  'cribb: invalid GRC20 registry key (expected gno.land/r/<path>.<SYMBOL>)': 'Use the GRC20 registry key: the token realm path, a dot, then the token symbol (for example gno.land/r/demo/defi/foo20.FOO).',
  'cribb: collateral token not registered': 'That key is not in the GRC20 registry (gno.land/r/nt/grc20reg/v0). The token realm must register itself first.',
  'cribb: token decimals do not match market config': 'The collateral decimals you entered differ from the token\'s own decimals.',
  'cribb: realm token balance does not back accounted collateral': 'The market holds fewer tokens than it has recorded (the token issuer may have burned or moved them). The market refuses to operate until it is backed.',
  'cribb: oracle price is stale': 'Price reporters have not submitted a fresh price recently.',
  'cribb: insufficient fresh oracle quorum': 'Not enough price reporters have a fresh price for this market.',
  'cribb: no valid oracle price (uninitialised, tripped or paused)': 'The price feed has no usable price (never set, or its circuit breaker tripped). Borrow, collateral withdrawal and liquidation wait for the administrator or a fresh in-band quorum price.',
  'cribb: market is paused': 'The administrator paused this market. Repay, lender withdrawal and liquidation remain available, and so does taking back collateral if you have no debt in this market.',
  'cribb: slippage limit violated': 'The share price moved past the guard attached to your transaction. Nothing was changed.',
  'cribb: payable functions must be called directly by a user (maketx call)': 'Send this from the wallet directly, not through another contract.',
}
export function extractContractError(text) {
  const m = String(text || '').match(/cribb: [^"\n\\]+?(?=(?:\s+\(|["\\\n]|$))/)
  return m ? m[0].trim() : null
}
export function explain(text) {
  const c = extractContractError(text)
  if (!c) return text
  return HINTS[c] ? `${c}. ${HINTS[c]}` : c
}
