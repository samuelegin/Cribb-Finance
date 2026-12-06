// All network configuration comes from env. Nothing is defaulted to a guessed value,
// because a wrong default chain id / RPC would silently point users at the wrong network.
const env = import.meta.env || {}
export const CHAIN_ID = (env.VITE_GNO_CHAIN_ID || '').trim()
export const RPC = (env.VITE_GNO_RPC_URL || env.VITE_GNO_RPC || '').trim()
export const REALM = (env.VITE_REALM || 'gno.land/r/g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm/cribb').trim()
export const REALM_ADDR = (env.VITE_REALM_ADDR || '').trim() // g1… address of the realm (GRC20 spender)
export const EXPLORER = (env.VITE_EXPLORER_URL || '').trim()
export const GAS_FEE = env.VITE_GAS_FEE || '1000000'       // ugnot
export const GAS_WANTED = env.VITE_GAS_WANTED || '30000000'
export const configProblems = () => [
  !CHAIN_ID && 'VITE_GNO_CHAIN_ID is not set (Onyx chain id).',
  !RPC && 'VITE_GNO_RPC_URL is not set (Onyx RPC endpoint).',
].filter(Boolean)
export const UPDATER_STATUS_URL = (env.VITE_UPDATER_STATUS_URL || "").trim() // optional JSON feed from the updater; absent = source health "not reported"
