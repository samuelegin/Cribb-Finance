// Central network registry. Every chain id, RPC endpoint, realm path and realm address the app uses lives here
// and nowhere else. Nothing else in the frontend may hard-code them.
//
// Defaults are the publicly known values for each network. Environment variables may override the endpoint,
// realm, explorer and deployment status (never a secret: everything under VITE_ is public in the bundle).
// Chain ids are fixed identifiers and cannot be overridden, so a typo can never point one network's UI at
// the other network's chain. Invalid overrides are reported in `problems` and the network fails closed.

export const MAINNET = 'mainnet'
export const ONYX = 'onyx'
export const REALM_PATH = 'gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb'

const DEFAULTS = {
  [MAINNET]: {
    id: MAINNET, name: 'Gno Mainnet', short: 'Mainnet', chainId: 'gnoland-1', isTestnet: false,
    rpc: 'https://rpc.gno.land', realm: REALM_PATH,
    // Not hard-coded: this is resolved from the deployed realm's own RealmAddress view at runtime and cross-checked against
    // the address derived from the realm path (see realmAddress.js). Set VITE_MAINNET_REALM_ADDR only after verifying it.
    realmAddr: '',
    explorer: '', // no explorer URL has been verified for this network; tx hashes are shown without a link
    deployment: { status: 'pending', note: 'The pure package is live. The Cribb realm was uploaded and is awaiting package approval, so it may not exist on-chain yet.' },
  },
  [ONYX]: {
    id: ONYX, name: 'Onyx Testnet', short: 'Onyx', chainId: 'onyx-1', isTestnet: true,
    rpc: 'https://rpc.onyx.testnets.gno.land:443', realm: REALM_PATH,
    realmAddr: 'g1034fzcz844r57zdg7zvtaupy7k7s6cydut5vz2',
    explorer: '',
    deployment: { status: 'deployed', note: 'Testnet deployment. No real value.' },
  },
}

const text = v => (typeof v === 'string' ? v.trim() : '')
const RPC_RE = /^https:\/\/[^\s/]+(:\d+)?(\/\S*)?$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/\S*)?$/
const REALM_RE = /^gno\.land\/r\/[a-z0-9_]+(\/[a-z0-9_]+)+$/
const ADDR_RE = /^g1[0-9a-z]{38}$/
const STATUS = ['pending', 'deployed']

/** Build the registry from an env-like object (import.meta.env in the app, a plain object in tests). Pure. */
export function buildNetworks(env = {}) {
  const pick = (...keys) => { for (const k of keys) { const v = text(env[k]); if (v) return v } return '' }
  const out = {}
  for (const [id, d] of Object.entries(DEFAULTS)) {
    const P = id === MAINNET ? 'VITE_MAINNET_' : 'VITE_ONYX_'
    // The pre-dual-network variables (VITE_GNO_*, VITE_REALM, VITE_REALM_ADDR, VITE_EXPLORER_URL) always meant Onyx; they keep working for it.
    const legacy = id === ONYX
    const n = {
      ...d, deployment: { ...d.deployment },
      rpc: pick(`${P}RPC_URL`, ...(legacy ? ['VITE_GNO_RPC_URL', 'VITE_GNO_RPC'] : [])) || d.rpc,
      realm: pick(`${P}REALM`, ...(legacy ? ['VITE_REALM'] : [])) || d.realm,
      realmAddr: pick(`${P}REALM_ADDR`, ...(legacy ? ['VITE_REALM_ADDR'] : [])) || d.realmAddr,
      explorer: pick(`${P}EXPLORER_URL`, ...(legacy ? ['VITE_EXPLORER_URL'] : [])) || d.explorer,
    }
    const st = pick(`${P}DEPLOYMENT_STATUS`)
    if (st) n.deployment.status = st
    const problems = []
    if (legacy) {
      const c = text(env.VITE_GNO_CHAIN_ID)
      if (c && c !== d.chainId) problems.push(`VITE_GNO_CHAIN_ID is “${c}” but ${d.name} is “${d.chainId}”. Chain ids are fixed; remove the variable or fix it.`)
    }
    if (!RPC_RE.test(n.rpc)) problems.push(`${d.name}: RPC URL must be https:// (or http://localhost), got “${n.rpc}”.`)
    if (!REALM_RE.test(n.realm)) problems.push(`${d.name}: realm path is not a valid gno.land/r/… path (“${n.realm}”).`)
    if (n.realmAddr && !ADDR_RE.test(n.realmAddr)) problems.push(`${d.name}: realm address is not a valid g1… address.`)
    if (n.explorer && !/^https:\/\//.test(n.explorer)) problems.push(`${d.name}: explorer URL must be https://.`)
    if (!STATUS.includes(n.deployment.status)) problems.push(`${d.name}: deployment status must be one of ${STATUS.join(', ')}.`)
    n.rpc = n.rpc.replace(/\/+$/, '')
    n.explorer = n.explorer.replace(/\/+$/, '')
    n.problems = problems
    out[id] = Object.freeze(n)
  }
  return Object.freeze(out)
}

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {}
export const NETWORKS = buildNetworks(env)
export const NETWORK_LIST = Object.freeze([NETWORKS[MAINNET], NETWORKS[ONYX]])
export const DEFAULT_NETWORK_ID = NETWORKS[text(env.VITE_DEFAULT_NETWORK)] ? text(env.VITE_DEFAULT_NETWORK) : ONYX // Onyx stays the default: the mainnet realm is not confirmed live

export const getNetwork = (id, nets = NETWORKS) => nets[id] || null
/** The supported network a wallet/RPC chain id belongs to, or null when the chain id is not one Cribb supports. */
export const networkByChainId = (chainId, nets = NETWORKS) => Object.values(nets).find(n => n.chainId === chainId) || null
export const describe = n => `${n.name} (${n.chainId})`
export const txUrl = (n, hash) => (n.explorer ? `${n.explorer}/tx/${hash}` : null)
