import { readFileSync } from 'node:fs'
import { parseDecimal } from './price.js'
import { WUGNOT_KEY } from './twap.js'

export const IDLE_REASON = 'No assets enabled'

export function loadConfig(env = process.env, read = p => readFileSync(p, 'utf8')) {
  const need = k => { const v = (env[k] || '').trim(); if (!v) throw new Error(`Missing env ${k}`); return v }
  const int = (k, d) => { const v = env[k] || d; if (!/^[1-9]\d*$/.test(String(v))) throw new Error(`Invalid ${k}`); return Number(v) }
  const file = JSON.parse(read(env.ASSETS_FILE || new URL('../assets.json', import.meta.url)))
  if (!Array.isArray(file.assets)) throw new Error('assets.json: assets must be an array')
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
  const apiAssets = assets.filter(a => sourceOf(a) === 'gnoswap-api')
  if (apiAssets.length) liq(file.quote, 'quote')
  for (const a of assets) {
    if (sourceOf(a) === 'onchain-twap') validatePool(a, text)
    else liq(a, a.tokenKey)
    if (!text(a.tokenKey)) throw new Error('asset: set tokenKey (the Onyx registry key used by the market)')
    // Onyx facts a human must establish before enabling; the updater additionally compares tokenKey and decimals with the market on every run.
    const v = a.onyxVerification
    if (!v || !['checkedBy', 'checkedAt', 'intendedAsset'].every(k => text(v[k])) || v.tokenKey !== a.tokenKey || v.decimals !== a.decimals || v.marketCollateralMatches !== true) {
      throw new Error(`${a.tokenKey}: onyxVerification (tokenKey, decimals, marketCollateralMatches=true, intendedAsset, checkedBy, checkedAt) must match this asset`)
    }
    // The decimals the price SOURCE assumes for one whole token (README \"Units\"). A human must establish it; it must equal the on-chain decimals.
    if (sourceOf(a) === 'gnoswap-api' && (!Number.isInteger(a.sourceDecimals) || a.sourceDecimals !== a.decimals)) throw new Error(`${a.tokenKey}: sourceDecimals must be set and equal decimals (the unit the price source quotes must match the on-chain token)`)
    if (![a.marketId, a.decimals, a.minChangeBps].every(Number.isInteger) || !/^\d+$/.test(a.minPrice ?? '') || !/^\d+$/.test(a.maxPrice ?? '')) throw new Error(`${a.tokenKey}: set marketId, decimals, minChangeBps, minPrice, maxPrice`)
  }
  if (new Set(assets.map(a => a.marketId)).size !== assets.length) throw new Error('Duplicate marketId')
  const chainId = need('CHAIN_ID')
  if (!['onyx-1', 'dev'].includes(chainId)) throw new Error('Testnet only: CHAIN_ID must be onyx-1 (or dev for local runs)')
  // api.gnoswap.io reflects the mainnet chain, not Onyx. The operator must accept that explicitly.
  if (apiAssets.length && env.ACCEPT_MAINNET_REFERENCE !== 'true') throw new Error('Set ACCEPT_MAINNET_REFERENCE=true to price testnet markets from mainnet GnoSwap data')
  const freshnessMode = env.FRESHNESS_MODE || 'strict'
  if (!['strict', 'series-heartbeat'].includes(freshnessMode)) throw new Error('Invalid FRESHNESS_MODE')
  const dryRun = env.DRY_RUN !== 'false'
  const requireSoleReporter = env.REQUIRE_SOLE_REPORTER !== 'false'
  return {
    idle: false, assets, quote: file.quote, chainId, freshnessMode, dryRun, requireSoleReporter,
    rpcUrl: need('RPC_URL'), realm: need('REALM'), reporter: need('REPORTER_ADDRESS'),
    mnemonic: dryRun ? null : need('REPORTER_MNEMONIC'),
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
  if (typeof p.minPoolLiquidity !== 'string' || !/^[1-9]\d*$/.test(p.minPoolLiquidity)) throw new Error(`${tk}: pool.minPoolLiquidity must be a positive integer string (raw GnoSwap pool liquidity)`)
  if (!Number.isSafeInteger(p.maxSpotDivergenceTicks) || p.maxSpotDivergenceTicks < 0) throw new Error(`${tk}: pool.maxSpotDivergenceTicks must be an integer >= 0 (1 tick = 0.01%)`)
  const pol = p.policy
  if (!pol || !['meaning', 'evidence', 'verifiedBy', 'verifiedAt'].every(k => text(pol[k]))) throw new Error(`${tk}: pool.policy (meaning, evidence, verifiedBy, verifiedAt) must document why these thresholds are safe`)
  if (!Number.isInteger(a.decimals)) throw new Error(`${tk}: set decimals`)
}
