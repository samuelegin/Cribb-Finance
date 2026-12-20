import { readFileSync } from 'node:fs'
import { parseDecimal } from './price.js'
import { WUGNOT_KEY, POOL_REALM } from './twap.js'
import { MAINNET_CHAIN_ID, SUPPORTED_CHAINS, mainnetAuthorizationPhrase } from './authorize.js'

export const IDLE_REASON = 'No assets enabled'

export function loadConfig(env = process.env, read = p => readFileSync(p, 'utf8')) {
  const need = k => { const v = (env[k] || '').trim(); if (!v) throw new Error(`Missing env ${k}`); return v }
  const int = (k, d) => { const v = env[k] || d; if (!/^[1-9]\d*$/.test(String(v))) throw new Error(`Invalid ${k}`); return Number(v) }
  // The assets file is chosen by chain: Onyx (and local dev) read assets.json exactly as before; gnoland-1 reads its own
  // assets.mainnet.json. Asset configuration is never shared between networks.
  const isMainnet = (env.CHAIN_ID || '').trim() === MAINNET_CHAIN_ID
  const file = JSON.parse(read(env.ASSETS_FILE || new URL(isMainnet ? '../assets.mainnet.json' : '../assets.json', import.meta.url)))
  if (!Array.isArray(file.assets)) throw new Error('assets file: assets must be an array')
  // A file declares which network it is for (`network`); an Onyx file may omit it (legacy). A mismatch is an error, so an Onyx
  // file can never be run against mainnet nor a mainnet file against Onyx.
  if (isMainnet ? file.network !== MAINNET_CHAIN_ID : file.network !== undefined && !['onyx-1', 'dev'].includes(file.network)) {
    throw new Error(`assets file is for network ${JSON.stringify(file.network ?? 'onyx-1 (unlabelled)')} but CHAIN_ID is ${env.CHAIN_ID}`)
  }
  // `enabled` must be an explicit boolean on every entry: a missing or malformed value ("true", 1, null) is a config
  // error, never silently read as disabled (that would hide an operator's intent to enable an asset).
  file.assets.forEach((a, i) => {
    if (a === null || typeof a !== 'object' || Array.isArray(a) || typeof a.enabled !== 'boolean') {
      throw new Error(`assets[${i}]${typeof a?.tokenKey === 'string' ? ` (${a.tokenKey})` : ''}: enabled must be true or false`)
    }
  })
  const assets = file.assets.filter(a => a.enabled === true)
  // Nothing enabled: nothing to price, so no quote/liquidity settings, API paths, RPC or reporter/wallet secrets are
  // needed or even read. Returned before any other validation; the caller must not fetch, connect or sign.
  if (!assets.length) return { idle: true, status: 'IDLE', reason: IDLE_REASON, assets: [] }
  const text = v => typeof v === 'string' && v.trim().length > 0
  // `liquidity` is undocumented by GnoSwap. Enabling an asset is an operator attestation that its meaning was
  // established (README "Liquidity"); the code cannot verify that, it only refuses to run without it.
  const liq = (a, label) => {
    if (!parseDecimal(a.minLiquidity)) throw new Error(`${label}: set minLiquidity`)
    const p = a.liquidityPolicy
    if (!p || !['meaning', 'evidence', 'verifiedBy', 'verifiedAt'].every(k => text(p[k]))) throw new Error(`${label}: liquidityPolicy (meaning, evidence, verifiedBy, verifiedAt) is required`)
    if (!text(a.sourcePath)) throw new Error(`${label}: set sourcePath (the path exactly as the GnoSwap API returns it)`)
  }
  const sourceOf = a => (a.source === undefined ? 'gnoswap-api' : a.source)
  for (const a of assets) if (!['gnoswap-api', 'onchain-twap'].includes(sourceOf(a))) throw new Error(`${a.tokenKey}: source must be gnoswap-api or onchain-twap`)
  // Mainnet prices come from the on-chain TWAP only. The GnoSwap API is a reference feed, not a fresh on-chain observation, so it is
  // refused on gnoland-1 before anything else is validated (an asset without `source` defaults to the API and is refused too).
  if (isMainnet) for (const a of assets) if (sourceOf(a) !== 'onchain-twap') throw new Error(`${a.tokenKey}: gnoland-1 assets must use source onchain-twap (GnoSwap API prices are not accepted for mainnet submissions)`)
  const apiAssets = assets.filter(a => sourceOf(a) === 'gnoswap-api')
  if (apiAssets.length) liq(file.quote, 'quote')
  // Mainnet context is read lazily so the Onyx path keeps its exact validation order and required variables.
  const mainnetReporter = () => need('MAINNET_REPORTER_ADDRESS')
  for (const a of assets) {
    if (isMainnet) {
      if (a.network !== MAINNET_CHAIN_ID) throw new Error(`${a.tokenKey}: asset.network must be ${MAINNET_CHAIN_ID}`)
      if ('onyxVerification' in a) throw new Error(`${a.tokenKey}: onyxVerification is an Onyx record and is not valid for gnoland-1 (use mainnetVerification)`)
    } else {
      if ('mainnetVerification' in a || a.network === MAINNET_CHAIN_ID) throw new Error(`${a.tokenKey}: this is a gnoland-1 asset and cannot be used on ${env.CHAIN_ID || 'this network'}`)
    }
    if (sourceOf(a) === 'onchain-twap') validatePool(a, text)
    else liq(a, a.tokenKey)
    if (!text(a.tokenKey)) throw new Error('asset: set tokenKey (the Onyx registry key used by the market)')
    if (isMainnet) {
      // Mainnet facts a human must establish on gnoland-1 itself. Every field is compared with this process's own configuration;
      // nothing is inherited from an Onyx record. The updater additionally compares tokenKey and decimals with the live market on every run.
      const v = a.mainnetVerification, realm = need('REALM')
      if (!v || !['checkedBy', 'checkedAt', 'intendedAsset'].every(k => text(v[k])) || v.chainId !== MAINNET_CHAIN_ID || v.tokenKey !== a.tokenKey || v.decimals !== a.decimals || v.marketId !== a.marketId || v.marketCollateralMatches !== true) {
        throw new Error(`${a.tokenKey}: mainnetVerification (chainId=gnoland-1, tokenKey, decimals, marketId, marketCollateralMatches=true, intendedAsset, checkedBy, checkedAt) must match this asset`)
      }
      if (v.realm !== realm || file.realm !== realm) throw new Error(`${a.tokenKey}: the verified realm (mainnetVerification.realm, file realm) must equal REALM for gnoland-1`)
      if (v.poolRealm !== POOL_REALM) throw new Error(`${a.tokenKey}: mainnetVerification.poolRealm must equal ${POOL_REALM}, the pool realm this updater reads (a human must confirm it on gnoland-1)`)
      if (v.reporter !== mainnetReporter()) throw new Error(`${a.tokenKey}: mainnetVerification.reporter must equal MAINNET_REPORTER_ADDRESS (the reporter registered on gnoland-1 for this market)`)
    } else {
      // Onyx facts a human must establish before enabling; the updater additionally compares tokenKey and decimals with the market on every run.
      const v = a.onyxVerification
      if (!v || !['checkedBy', 'checkedAt', 'intendedAsset'].every(k => text(v[k])) || v.tokenKey !== a.tokenKey || v.decimals !== a.decimals || v.marketCollateralMatches !== true) {
        throw new Error(`${a.tokenKey}: onyxVerification (tokenKey, decimals, marketCollateralMatches=true, intendedAsset, checkedBy, checkedAt) must match this asset`)
      }
    }
    // The decimals the price SOURCE assumes for one whole token (README \"Units\"). A human must establish it; it must equal the on-chain decimals.
    if (sourceOf(a) === 'gnoswap-api' && (!Number.isInteger(a.sourceDecimals) || a.sourceDecimals !== a.decimals)) throw new Error(`${a.tokenKey}: sourceDecimals must be set and equal decimals (the unit the price source quotes must match the on-chain token)`)
    if (![a.marketId, a.decimals, a.minChangeBps].every(Number.isInteger) || !/^\d+$/.test(a.minPrice ?? '') || !/^\d+$/.test(a.maxPrice ?? '')) throw new Error(`${a.tokenKey}: set marketId, decimals, minChangeBps, minPrice, maxPrice`)
  }
  if (new Set(assets.map(a => a.marketId)).size !== assets.length) throw new Error('Duplicate marketId')
  const chainId = need('CHAIN_ID')
  if (!SUPPORTED_CHAINS.includes(chainId)) throw new Error(`Unsupported CHAIN_ID “${chainId}”: must be onyx-1, ${MAINNET_CHAIN_ID} (explicit authorization required to sign) or dev for local runs`)
  // api.gnoswap.io reflects the mainnet chain, not Onyx. The operator must accept that explicitly.
  if (apiAssets.length && env.ACCEPT_MAINNET_REFERENCE !== 'true') throw new Error('Set ACCEPT_MAINNET_REFERENCE=true to price testnet markets from mainnet GnoSwap data')
  const freshnessMode = env.FRESHNESS_MODE || 'strict'
  if (!['strict', 'series-heartbeat'].includes(freshnessMode)) throw new Error('Invalid FRESHNESS_MODE')
  const dryRun = env.DRY_RUN !== 'false'
  const requireSoleReporter = env.REQUIRE_SOLE_REPORTER !== 'false'
  // Signer and reporter are network-specific: gnoland-1 reads only MAINNET_REPORTER_*, Onyx/dev read only REPORTER_*, so a key
  // configured for one network can never be picked up by the other.
  const realm = need('REALM')
  const reporter = isMainnet ? need('MAINNET_REPORTER_ADDRESS') : need('REPORTER_ADDRESS')
  // Separate, explicit authorization before any mainnet transaction can be signed. DRY_RUN=false alone is not enough, and
  // ACCEPT_MAINNET_REFERENCE (a testnet-only acknowledgement about reference prices) is not consulted here at all.
  let mainnetSigningAuthorized = false
  if (isMainnet && !dryRun) {
    if (env.MAINNET_SIGNING_AUTHORIZATION !== mainnetAuthorizationPhrase(reporter, realm)) {
      throw new Error('Mainnet signing is not authorized. DRY_RUN=false on gnoland-1 additionally requires MAINNET_SIGNING_AUTHORIZATION set to the exact phrase for this reporter and realm (see updater/README.md)')
    }
    mainnetSigningAuthorized = true
  }
  return {
    idle: false, assets, quote: file.quote, chainId, mainnet: isMainnet, mainnetSigningAuthorized, freshnessMode, dryRun, requireSoleReporter,
    rpcUrl: need('RPC_URL'), realm, reporter,
    mnemonic: dryRun ? null : need(isMainnet ? 'MAINNET_REPORTER_MNEMONIC' : 'REPORTER_MNEMONIC'),
    maxSeriesAgeSec: int('MAX_SERIES_AGE_SECONDS', 15300), maxBlockAgeSec: int('MAX_BLOCK_AGE_SECONDS', 120),
    runIntervalBlocks: BigInt(int('RUN_INTERVAL_BLOCKS', 100)),
    maxMarketPriceAgeBlocks: BigInt(int('MAX_MARKET_PRICE_AGE_BLOCKS', 720)), maxMarketJumpBps: BigInt(int('MAX_MARKET_JUMP_BPS', 2000)),
    timeoutMs: int('RUN_TIMEOUT_SECONDS', 120) * 1000,
    gasWanted: int('GAS_WANTED', 30000000), gasFee: int('GAS_FEE_UGNOT', 1000000), maxDeposit: int('MAX_DEPOSIT_UGNOT', 1000000),
    webhook: (env.ALERT_WEBHOOK_URL || '').trim(),
  }
}

// On-chain TWAP asset (README "On-chain TWAP"). Every threshold is an operator decision with a written rationale; nothing is defaulted.
function validatePool(a, text) {
  const tk = a.tokenKey
  if (!text(tk)) throw new Error('asset: set tokenKey (the Onyx registry key used by the market)')
  const p = a.pool
  if (!p || typeof p !== 'object') throw new Error(`${tk}: pool settings are required for source onchain-twap`)
  if (!text(p.path) || !p.path.startsWith(`${WUGNOT_KEY}:${tk}:`) || !/^\d+$/.test(p.path.slice(`${WUGNOT_KEY}:${tk}:`.length))) {
    throw new Error(`${tk}: pool.path must be "${WUGNOT_KEY}:${tk}:<fee>" (token0 wugnot, token1 the market collateral)`)
  }
  const posInt = v => Number.isSafeInteger(v) && v > 0
  if (!posInt(p.lookbackSec) || !posInt(p.maxNewestAgeSec) || p.maxNewestAgeSec > p.lookbackSec) throw new Error(`${tk}: pool.lookbackSec and pool.maxNewestAgeSec must be positive integers with maxNewestAgeSec <= lookbackSec`)
  if (typeof p.minPoolLiquidity !== 'string' || !/^[1-9]\d*$/.test(p.minPoolLiquidity)) throw new Error(`${tk}: pool.minPoolLiquidity must be a positive integer string (raw GnoSwap CURRENT pool liquidity, GetLiquidity)`)
  // Historical harmonic mean liquidity (OracleConsult) is a different quantity from current liquidity (GetLiquidity) and has its own floor.
  if (typeof p.minHarmonicMeanLiquidity !== 'string' || !/^[1-9]\d*$/.test(p.minHarmonicMeanLiquidity)) throw new Error(`${tk}: pool.minHarmonicMeanLiquidity must be a positive integer string (raw GnoSwap harmonic mean liquidity over lookbackSec; a separate floor from minPoolLiquidity)`)
  if (!Number.isSafeInteger(p.maxSpotDivergenceTicks) || p.maxSpotDivergenceTicks < 0) throw new Error(`${tk}: pool.maxSpotDivergenceTicks must be an integer >= 0 (1 tick = 0.01%)`)
  const pol = p.policy
  if (!pol || !['meaning', 'evidence', 'verifiedBy', 'verifiedAt'].every(k => text(pol[k]))) throw new Error(`${tk}: pool.policy (meaning, evidence, verifiedBy, verifiedAt) must document why these thresholds are safe`)
  if (!Number.isInteger(a.decimals)) throw new Error(`${tk}: set decimals`)
}
