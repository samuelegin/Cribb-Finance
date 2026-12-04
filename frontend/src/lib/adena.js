// Real Adena integration. No simulated results: every function either returns what the wallet/chain
// returned or throws a typed error.
import { CHAIN_ID, GAS_FEE, GAS_WANTED } from './config.js'
import { networkId, getTx, txError } from './rpc.js'
import { explain } from './errors.js'

export class WalletError extends Error { constructor(kind, msg) { super(msg); this.kind = kind } }
// kinds: no_wallet | rejected | wrong_network | locked | failed | unconfirmed

export const hasAdena = () => typeof window !== 'undefined' && !!window.adena
const REJECT = /reject|denied|cancel|declin|refus/i
const rejected = r => REJECT.test(`${r?.type || ''} ${r?.message || ''}`) || r?.code === 4000 && REJECT.test(r?.message || '')

export async function getAccount() {
  if (!hasAdena()) throw new WalletError('no_wallet', 'Adena wallet not detected. Install the Adena extension to connect.')
  const r = await window.adena.GetAccount()
  if (r?.status !== 'success') throw new WalletError(/lock/i.test(r?.message || '') ? 'locked' : 'failed', r?.message || 'Could not read the Adena account (is the wallet unlocked?)')
  return { address: r.data.address, chainId: r.data.chainId }
}

export async function connect() {
  if (!hasAdena()) throw new WalletError('no_wallet', 'Adena wallet not detected. Install the Adena extension to connect.')
  const e = await window.adena.AddEstablish('Cribb Finance')
  if (e?.status !== 'success' && e?.code !== 4001 /* already connected */) {
    throw new WalletError(rejected(e) ? 'rejected' : 'failed', rejected(e) ? 'Connection request was rejected in Adena.' : (e?.message || 'Adena connection failed.'))
  }
  return getAccount()
}

export async function switchToConfiguredNetwork() {
  const r = await window.adena.SwitchNetwork(CHAIN_ID)
  if (r?.status !== 'success') throw new WalletError(rejected(r) ? 'rejected' : 'wrong_network', r?.message || `Adena could not switch to ${CHAIN_ID}. Add the network in Adena first.`)
  return getAccount()
}

// Wallet chain must equal configured chain, and the RPC we read from must be that same chain.
export async function validateNetwork(account) {
  if (!CHAIN_ID) return { ok: false, reason: 'config', message: 'VITE_GNO_CHAIN_ID is not configured.' }
  if (account && account.chainId !== CHAIN_ID) return { ok: false, reason: 'wallet', message: `Adena is on “${account.chainId}”. Switch to “${CHAIN_ID}” (Onyx testnet).` }
  try {
    const net = await networkId()
    if (net !== CHAIN_ID) return { ok: false, reason: 'rpc', message: `RPC reports chain “${net}”, expected “${CHAIN_ID}”. Reads are disabled to avoid showing the wrong network.` }
  } catch (e) { return { ok: false, reason: 'rpc', message: `Cannot reach the RPC: ${e.message}` } }
  return { ok: true }
}

export function onWalletChange(cb) {
  if (!hasAdena() || !window.adena.On) return () => {}
  const h = () => cb()
  try { window.adena.On('changedAccount', h); window.adena.On('changedNetwork', h) } catch { /* older Adena */ }
  return () => {}
}

// Send one MsgCall and wait for on-chain confirmation. `onState` receives: signing -> pending(hash) -> confirmed.
// Throws WalletError(kind) on rejection/failure/unconfirmed. Never reports success before the chain confirms.
export async function sendCall({ pkg, func, args = [], send = 0n }, onState = () => {}) {
  const acct = await getAccount()
  const v = await validateNetwork(acct)
  if (!v.ok) throw new WalletError('wrong_network', v.message)
  onState({ phase: 'signing' })
  let r
  try {
    r = await window.adena.DoContract({
      messages: [{ type: '/vm.m_call', value: { caller: acct.address, send: send > 0n ? `${send}ugnot` : '', pkg_path: pkg, func, args: args.map(String) } }],
      gasFee: Number(GAS_FEE), gasWanted: Number(GAS_WANTED),
    })
  } catch (e) { throw new WalletError(REJECT.test(e?.message || '') ? 'rejected' : 'failed', e?.message || 'Wallet error') }
  if (r?.status !== 'success') {
    if (rejected(r)) throw new WalletError('rejected', 'You rejected the transaction in Adena.')
    throw new WalletError('failed', explain(r?.message || 'Transaction failed.'))
  }
  const hash = r?.data?.hash
  if (!hash) throw new WalletError('unconfirmed', 'Adena did not return a transaction hash; cannot confirm on-chain.')
  onState({ phase: 'pending', hash })
  for (let i = 0; i < 30; i++) {
    const tx = await getTx(hash)
    if (tx) {
      const err = txError(tx)
      if (err) throw new WalletError('failed', `Contract error: ${explain(err)}`)
      onState({ phase: 'confirmed', hash })
      return { hash, height: tx.height }
    }
    await new Promise(res => setTimeout(res, 2000))
  }
  throw new WalletError('unconfirmed', 'Transaction submitted but not confirmed within 60s. Check the explorer before retrying.')
}
