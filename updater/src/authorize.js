// The single rule for "may this process sign or broadcast a transaction for this chain?". Pure, no imports.
// Used in three independent places (config load, signer construction, and immediately before every submit) so that no single
// missed check can let a mainnet transaction out. Testnet / local chains keep their existing rule: DRY_RUN=false.
export const MAINNET_CHAIN_ID = 'gnoland-1'
export const SUPPORTED_CHAINS = ['onyx-1', MAINNET_CHAIN_ID, 'dev']

/** The exact value MAINNET_SIGNING_AUTHORIZATION must have. It names the chain, the reporter and the realm, so an
 *  authorization written for one reporter or realm can never authorize another. It is never defaulted. */
export const mainnetAuthorizationPhrase = (reporter, realm) => `authorize-mainnet-signing:${MAINNET_CHAIN_ID}:${reporter}:${realm}`

export function assertMayBroadcast(cfg) {
  if (!SUPPORTED_CHAINS.includes(cfg?.chainId)) throw new Error(`Refusing to sign: unsupported chain “${cfg?.chainId}”`)
  if (cfg.dryRun !== false) throw new Error('Refusing to sign: DRY_RUN is not false')
  if (cfg.chainId === MAINNET_CHAIN_ID && cfg.mainnetSigningAuthorized !== true) {
    throw new Error('Refusing to sign on gnoland-1: mainnet signing is not explicitly authorized (MAINNET_SIGNING_AUTHORIZATION)')
  }
}
