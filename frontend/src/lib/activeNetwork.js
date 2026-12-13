// Which network the APP is pointed at (user-selectable). This is independent of which network the wallet is on:
// wallet.js compares the two and blocks transactions unless they match. The choice is remembered per browser.
import { NETWORKS, DEFAULT_NETWORK_ID } from './networks.js'

const KEY = 'cribb-network'
const subs = new Set()
const load = () => { try { const v = globalThis.localStorage?.getItem(KEY); return NETWORKS[v] ? v : DEFAULT_NETWORK_ID } catch { return DEFAULT_NETWORK_ID } }
let current = load()

export const getActiveNetworkId = () => current
export const getActiveNetwork = () => NETWORKS[current]
export function setActiveNetwork(id) {
  if (!NETWORKS[id]) throw new Error(`Unknown network “${id}”`)
  if (id === current) return NETWORKS[id]
  current = id
  try { globalThis.localStorage?.setItem(KEY, id) } catch { /* storage unavailable: choice lasts for this page load */ }
  subs.forEach(cb => { try { cb(NETWORKS[id]) } catch { /* a bad subscriber must not block the others */ } })
  return NETWORKS[id]
}
export function subscribeNetwork(cb) { subs.add(cb); return () => subs.delete(cb) }
