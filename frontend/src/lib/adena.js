// Real Adena integration. No simulated results: every function either returns what the wallet/chain
// returned or throws a typed error.
//
// What is relied on (all of it already used by this app before dual-network support; none of it could be checked
// against an installed SDK because the app talks to the injected `window.adena` object directly):
//   GetAccount() -> { status, data: { address, chainId } }   the ONLY source of truth for the wallet's chain id
//   AddEstablish(name), DoContract(tx)                        connect / sign+broadcast
//   SwitchNetwork(chainId)                                    optional: feature-detected, result is always re-verified
//   On(event, cb)                                             optional: feature-detected, polling is the fallback
// A network switch is never reported as done because Adena said so; it is done when GetAccount() says so.
import { GAS_FEE, GAS_WANTED } from './config.js'
import { networkId, getTx, txError } from './rpc.js'
import { explain } from './errors.js'
import { evaluateNetwork } from './walletNetwork.js'
import { describe } from './networks.js'

export class WalletError extends Error { constructor(kind, msg) { super(msg); this.kind = kind } }
// kinds: no_wallet | rejected | wrong_network | switch_unsupported | locked | failed | unconfirmed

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

/** Ask Adena to switch to `net`, then VERIFY with GetAccount(). Returns the verified account or throws. */
export async function switchWalletTo(net) {
  if (!hasAdena()) throw new WalletError('no_wallet', 'Adena wallet not detected. Install the Adena extension to connect.')
  const manual = `Open Adena, switch to ${describe(net)}, then return here.`
  if (typeof window.adena.SwitchNetwork !== 'function') throw new WalletError('switch_unsupported', `This version of Adena does not let a website switch networks. ${manual}`)
  let r
  try { r = await window.adena.SwitchNetwork(net.chainId) } catch (e) { r = { status: 'failure', message: e?.message } }
  if (r?.status !== 'success') throw new WalletError(rejected(r) ? 'rejected' : 'wrong_network', `${rejected(r) ? 'The network switch was rejected in Adena.' : `Adena could not switch to ${describe(net)}${r?.message ? ` (${r.message})` : ''}. Add the network in Adena first.`} ${manual}`)
  const acct = await getAccount()
  if (acct.chainId !== net.chainId) throw new WalletError('wrong_network', `Adena said the switch succeeded but the wallet is still on “${acct.chainId}”, so nothing was changed. ${manual}`)
  return acct
}

/** May the app use `net` with this wallet account (null = reads only)? Checks the wallet's chain, then the RPC's own chain. */
export async function validateNetwork(account, net) {
  if (!net || net.problems?.length) return evaluateNetwork({ selected: net, wallet: account ? { chainId: account.chainId } : null })
  const wallet = account ? { chainId: account.chainId } : null
  const early = evaluateNetwork({ selected: net, wallet })       // wallet problems first: no RPC round trip needed to refuse
  if (!early.ok) return early
  let rpc
  try { rpc = { chainId: await networkId(net) } } catch (e) { rpc = { error: e.message } }
  return evaluateNetwork({ selected: net, wallet, rpc })
}

/** Calls cb() whenever the connected account or the wallet's chain changes. Uses Adena's events when present AND polls
 *  GetAccount() (every `intervalMs`, and when the tab regains focus) because event support is not guaranteed.
 *  Returns an unsubscribe function. */
export function watchWallet(cb, { intervalMs = 5000 } = {}) {
  if (!hasAdena()) return () => {}
  let alive = true, last, timer = null
  const fire = () => { if (alive) cb() }
  if (typeof window.adena.On === 'function') {
    for (const ev of ['changedAccount', 'changedNetwork']) { try { window.adena.On(ev, fire) } catch { /* event not supported by this Adena: polling covers it */ } }
  }
  const poll = async () => {
    if (!alive) return
    let key
    try { const a = await getAccount(); key = `${a.address}|${a.chainId}` } catch { key = 'none' }
    if (!alive) return
    if (last !== undefined && key !== last) { last = key; fire() } else last = key
  }
  const onVis = () => { if (typeof document === 'undefined' || document.visibilityState !== 'hidden') poll() }
  timer = setInterval(poll, intervalMs)
  if (typeof window.addEventListener === 'function') { window.addEventListener('focus', onVis) }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', onVis)
  poll()
  return () => {
    alive = false; clearInterval(timer)
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') window.removeEventListener('focus', onVis)
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') document.removeEventListener('visibilitychange', onVis)
  }
}

// Send one MsgCall to `net` and wait for on-chain confirmation. `onState` receives: signing -> pending(hash) -> confirmed.
// The wallet's chain and the RPC's chain are both verified against `net` immediately before signing; on any mismatch
// nothing is sent. Never redirects to another network. Never reports success before the chain confirms.
export async function sendCall({ net, pkg, func, args = [], send = 0n }, onState = () => {}) {
  if (!net) throw new WalletError('wrong_network', 'No network selected; nothing was sent.')
  const acct = await getAccount()
  const v = await validateNetwork(acct, net)
  if (!v.ok) throw new WalletError('wrong_network', v.message)
  onState({ phase: 'signing', network: net.id })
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
  onState({ phase: 'pending', hash, network: net.id })
  for (let i = 0; i < 30; i++) {
    const tx = await getTx(net, hash)
    if (tx) {
      const err = txError(tx)
      if (err) throw new WalletError('failed', `Contract error: ${explain(err)}`)
      onState({ phase: 'confirmed', hash, network: net.id })
      return { hash, height: tx.height, network: net.id }
    }
    await new Promise(res => setTimeout(res, 2000))
  }
  throw new WalletError('unconfirmed', `Transaction submitted to ${net.name} but not confirmed within 60s.${net.explorer ? ' Check the explorer' : ' Check your wallet history'} before retrying.`)
}
