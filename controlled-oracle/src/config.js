import { readFileSync } from 'node:fs'
import { mainnetAuthorizationPhrase } from '../../updater/src/authorize.js'

const U64_MAX = 18446744073709551615n

/** "0.052" -> price scaled the way the realm wants it: ugnot per whole token * PriceScale(1e6) = GNOT * 1e12. Exact integer math. */
export function priceFromGnot(s) {
  if (typeof s !== 'string' || !/^\d+(\.\d{1,12})?$/.test(s)) throw new Error(`priceGnot must be a decimal string with at most 12 decimals, got ${JSON.stringify(s)}`)
  const [i, f = ''] = s.split('.')
  const p = BigInt(i) * 10n ** 12n + BigInt(f.padEnd(12, '0'))
  if (p <= 0n || p > U64_MAX) throw new Error(`priceGnot out of range: ${s}`)
  return p
}

export function loadConfig(env = process.env, read = p => readFileSync(p, 'utf8')) {
  const need = k => { const v = (env[k] || '').trim(); if (!v) throw new Error(`Missing env ${k}`); return v }
  const int = (k, d) => { const v = env[k] || d; if (!/^\d+$/.test(String(v))) throw new Error(`Invalid ${k}`); return Number(v) }
  const file = JSON.parse(env.PRICES_JSON?.trim() || read(env.PRICES_FILE || new URL('../prices.json', import.meta.url)))
  if (!Array.isArray(file.markets) || !file.markets.length) throw new Error('prices: markets must be a non-empty array')
  const markets = file.markets.map((m, i) => {
    if (!Number.isInteger(m.marketId) || m.marketId < 1) throw new Error(`markets[${i}]: marketId must be a positive integer`)
    const mode = m.mode ?? 'fixed'
    if (!['fixed', 'wobble'].includes(mode)) throw new Error(`markets[${i}]: mode must be fixed or wobble`)
    const wobbleBps = mode === 'wobble' ? Number(m.wobbleBps ?? 50) : 0
    if (!Number.isInteger(wobbleBps) || wobbleBps < 0 || wobbleBps > 500) throw new Error(`markets[${i}]: wobbleBps must be 0..500`)
    return { marketId: m.marketId, symbol: String(m.symbol ?? m.marketId), target: priceFromGnot(m.priceGnot), mode, wobbleBps }
  })
  if (new Set(markets.map(m => m.marketId)).size !== markets.length) throw new Error('Duplicate marketId')
  const chainId = need('CHAIN_ID')
  const mainnetOptIn = chainId === 'gnoland-1' && env.ALLOW_MAINNET_ORACLE === 'true'
  if (!['onyx-1', 'dev'].includes(chainId) && !mainnetOptIn) throw new Error('Testnet only: CHAIN_ID must be onyx-1 (or dev). For gnoland-1 set ALLOW_MAINNET_ORACLE=true explicitly.')
  const dryRun = env.DRY_RUN !== 'false'
  let mainnetSigningAuthorized = false
  if (chainId === 'gnoland-1' && !dryRun) {
    const phrase = mainnetAuthorizationPhrase(need('REPORTER_ADDRESS'), need('REALM'))
    if (env.MAINNET_SIGNING_AUTHORIZATION !== phrase) throw new Error(`DRY_RUN=false on gnoland-1 requires MAINNET_SIGNING_AUTHORIZATION=${phrase}`)
    mainnetSigningAuthorized = true
  }
  return {
    markets, chainId, dryRun, mainnetSigningAuthorized,
    rpcUrl: need('RPC_URL'), realm: need('REALM'), reporter: need('REPORTER_ADDRESS'),
    mnemonic: dryRun ? '' : need('REPORTER_MNEMONIC'),
    maxBlockAgeSec: int('MAX_BLOCK_AGE_SECONDS', 120),
    timeoutMs: int('RUN_TIMEOUT_SECONDS', 120) * 1000,
    // Stay safely under the market's own jump limit (default 2000 bps) so the circuit breaker never trips.
    stepMarginBps: int('STEP_MARGIN_BPS', 200),
    gasWanted: need('GAS_WANTED'), gasFee: need('GAS_FEE_UGNOT'), maxDeposit: String(int('MAX_DEPOSIT_UGNOT', 1000000)),
  }
}
