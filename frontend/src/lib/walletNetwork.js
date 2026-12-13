// Pure decision: may the app talk to / transact on `selected` right now? No I/O, no globals.
// Order matters: the most basic problem is reported first. Every non-ok result carries a human message.
import { networkByChainId, describe } from './networks.js'

/** @param selected  the app's selected network object
 *  @param wallet    { chainId } as reported by the wallet, or null when no wallet is connected (reads only)
 *  @param rpc       { chainId } the selected network's RPC reports, or { error }, or null when not checked yet */
export function evaluateNetwork({ selected, wallet = null, rpc = null }) {
  const base = { selected, walletNetwork: wallet ? networkByChainId(wallet.chainId) : null }
  if (!selected) return { ...base, ok: false, reason: 'config', message: 'No network is selected.' }
  if (selected.problems.length) return { ...base, ok: false, reason: 'config', message: selected.problems.join(' ') }
  if (wallet) {
    if (!base.walletNetwork) return { ...base, ok: false, reason: 'unsupported', message: `Adena is on “${wallet.chainId || 'an unknown network'}”, which Cribb does not support. Switch Adena to ${describe(networkByChainId('gnoland-1') || selected)} or ${describe(networkByChainId('onyx-1') || selected)}.` }
    if (wallet.chainId !== selected.chainId) return { ...base, ok: false, reason: 'wallet', message: `Adena is on ${describe(base.walletNetwork)} but Cribb is set to ${describe(selected)}. Transactions are blocked until they match. Switch Adena to ${selected.name}, or change the network in Cribb.` }
  }
  if (rpc) {
    if (rpc.error) return { ...base, ok: false, reason: 'rpc', message: `Cannot reach the ${selected.name} RPC: ${rpc.error}` }
    if (rpc.chainId !== selected.chainId) return { ...base, ok: false, reason: 'rpc', message: `The ${selected.name} RPC reports chain “${rpc.chainId}”, expected “${selected.chainId}”. Reads and transactions are disabled so data from the wrong network is never shown.` }
  }
  return { ...base, ok: true }
}
