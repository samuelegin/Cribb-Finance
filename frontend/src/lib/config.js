// Network endpoints, chain ids and realm addresses live in networks.js (one entry per supported network).
// This file keeps only settings that are not network-specific.
const env = (typeof import.meta !== 'undefined' && import.meta.env) || {}
export const GAS_FEE = env.VITE_GAS_FEE || '1000000'       // ugnot
export const GAS_WANTED = env.VITE_GAS_WANTED || '30000000'
export const UPDATER_STATUS_URL = (env.VITE_UPDATER_STATUS_URL || '').trim() // optional JSON feed from the updater (Onyx only); absent = source health "not reported"
