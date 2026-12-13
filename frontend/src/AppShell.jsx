import { useCallback, useEffect, useRef, useState } from 'react'
import { NETWORKS, NETWORK_LIST, txUrl } from './lib/networks.js'
import { getActiveNetwork, setActiveNetwork, subscribeNetwork } from './lib/activeNetwork.js'
import { MenuButton } from './site.jsx'
import { WalletError, getAccount, connect as adenaConnect, validateNetwork, switchWalletTo, watchWallet, hasAdena } from './lib/adena.js'
import { GAPS, MAX_U64, validTokenKey } from './lib/abi.js'
import { Unavailable, realmStatus, fetchMarkets, fetchPosition, verifiedRealmAddress, previewShares, nativeBalance, writeTx, approveCollateral, capabilities } from './lib/cribb.js'
import { parseUnits, formatUnits } from './lib/units.js'
import { rateAt } from './lib/curve.js'
import RateCurve from './RateCurve.jsx'

const pct = n => n == null ? '—' : `${(n * 100).toFixed(1)}%`
const f2 = n => Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'
const go = h => { window.location.hash = h }
// Stage B realm: MarketJSON supplies the full RiskConfig, so rate/LTV are real. Against a Stage A realm (Render only)
// those fields stay undefined and render as "—" (hasCfg).
const rate = rateAt
const norm = m => ({ ...m, supplied: Number(m.totalSupplyAssets) / 1e6, borrowed: Number(m.totalBorrowAssets) / 1e6 })
const hasCfg = m => m.kink != null && m.base != null
const stats = m => { const u = m.supplied ? Math.min(1, m.borrowed / m.supplied) : (m.borrowed > 0 ? 1 : 0), b = hasCfg(m) ? rate(m, u) : null
  return { u, b, s: b == null ? null : b * u, avail: Math.max(0, m.supplied - m.borrowed) } }
import { oracleStatus } from './lib/oracleStatus.js'
import { onChainLabel, sourceStatus, oracleActionBlock, REFERENCE_DISCLOSURE, REFERENCE_DETAIL } from './lib/sourceStatus.js'
import { UPDATER_STATUS_URL } from './lib/config.js'
import { GNOSWAP_PRICES_URL, GNOSWAP_PRICES_PROXY, parseUsdPrices, gnotUsd, collateralUsd, uiDec, usdValue, fmtUsd } from './lib/usd.js'

// USD reference prices from GnoSwap (mainnet reference, display only). One shared fetch, refreshed every 60s; silent when unavailable.
let usdCache = null
const usdSubs = new Set()
let usdTimer = null
async function loadUsd() {
  for (const url of [GNOSWAP_PRICES_URL, GNOSWAP_PRICES_PROXY]) {
    try {
      const r = await fetch(url, { cache: 'no-store' })
      const m = r.ok ? parseUsdPrices(await r.json()) : null
      if (m && m.size) { usdCache = m; usdSubs.forEach(f => f(m)); return }
    } catch { /* try the next route */ }
  }
}
function useUsdPrices() {
  const [p, setP] = useState(usdCache)
  useEffect(() => {
    usdSubs.add(setP)
    if (!usdTimer) { loadUsd(); usdTimer = setInterval(loadUsd, 60000) }
    return () => { usdSubs.delete(setP); if (!usdSubs.size) { clearInterval(usdTimer); usdTimer = null } }
  }, [])
  return p
}
const usdLine = (raw, dec, price) => fmtUsd(usdValue(raw, dec, price))
const oracleLabel = m => onChainLabel(m, true) + (m.paused ? ' · Paused' : '')

// Optional feed published by the updater operator. Without it (today: always) source health is "not reported".
function useUpdaterReport() {
  const [r, setR] = useState(null)
  useEffect(() => {
    if (!UPDATER_STATUS_URL) return
    let live = true
    fetch(UPDATER_STATUS_URL, { cache: 'no-store' }).then(x => (x.ok ? x.json() : null)).then(j => live && setR(j)).catch(() => live && setR(null))
    return () => { live = false }
  }, [])
  return r
}
const SRC_TONE = { healthy: 'bg-lime/30', source_unavailable: 'bg-red-100 text-red-800', insufficient_liquidity: 'bg-amber-100 text-amber-900', report_stale: 'bg-paper text-slate', not_reported: 'bg-paper text-slate' }
function OraclePanel({ m }) {
  const src = sourceStatus(useUpdaterReport(), m.id)
  const chainTone = m.tripped ? 'bg-red-100 text-red-800' : m.oracleUsable === true ? 'bg-lime/30' : 'bg-amber-100 text-amber-900'
  return (
    <div className="rounded-xl border border-obsidian/10 p-3 text-xs md:p-4" data-testid="oracle-panel">
      <div className="flex flex-wrap items-center gap-2"><span className="text-slate">On-chain (authoritative):</span><span className={`rounded-full px-2.5 py-1 ${chainTone}`}>{onChainLabel(m)}</span></div>
      <div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-slate">Price feed:</span><span className={`rounded-full px-2.5 py-1 ${SRC_TONE[src.state]}`}>{src.label}</span></div>
      <p className="mt-3 font-semibold">{REFERENCE_DISCLOSURE}</p>
      <p className="mt-1 text-slate">{REFERENCE_DETAIL} Repayment does not depend on the oracle or its source.</p>
    </div>)
}

const ICONS = { GNOT: 'gnot.svg', wUGNOT: 'wugnot.svg', GNS: 'gns.svg', USDC: 'usdc.png', USDT: 'usdt.png', PERUN: 'perun.svg', GNOMIC: 'gnomic.svg', GNOMI: 'gnomi.svg' }
function TokenIcon({ s, size = 32 }) {
  const [bad, setBad] = useState(!ICONS[s])
  return bad
    ? <span style={{ width: size, height: size }} className="grid shrink-0 place-content-center rounded-full bg-obsidian font-mono text-xs font-bold text-lime">{s[0]}</span>
    : <img src={`/tokens/${ICONS[s]}`} alt="" width={size} height={size} onError={() => setBad(true)} className="shrink-0 rounded-full object-contain" style={{ width: size, height: size }} />
}
const Pair = ({ a, b, size = 40 }) => <span className="flex shrink-0 -space-x-3"><TokenIcon s={a} size={size} /><span className="rounded-full ring-2 ring-paper"><TokenIcon s={b} size={size} /></span></span>

const Card = ({ children, className = '' }) => <div className={`min-w-0 rounded-2xl border border-obsidian/10 bg-white p-4 sm:p-5 ${className}`}>{children}</div>
const Stat = ({ label, value, unit, sub }) => (
  <Card><div className="text-xs text-slate sm:text-sm">{label}</div>
    <div className="display mt-1 text-3xl sm:text-4xl md:text-3xl lg:text-4xl xl:text-5xl" style={{ fontVariantNumeric: 'tabular-nums' }}>{value}{unit && <span className="ml-1.5 font-mono text-xs font-normal normal-case tracking-normal text-slate sm:ml-2 sm:text-sm">{unit}</span>}</div>
    {sub && <div className="mt-1 font-mono text-xs text-slate sm:text-sm">{sub}</div>}</Card>
)
const Btn = ({ children, ...p }) => <button {...p} className={`rounded-full bg-lime px-5 py-3 text-sm font-semibold text-obsidian transition hover:brightness-95 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 sm:px-6 sm:text-base ${p.className || ''}`}>{children}</button>

function Terms({ onOk }) {
  const [ok, setOk] = useState(false)
  useEffect(() => { const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = prev } }, [])
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-obsidian/60 sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="terms-title" className="max-h-[85svh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl bg-white px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-5 sm:rounded-3xl sm:p-6">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-obsidian/15 sm:hidden" />
        <h2 id="terms-title" className="display text-2xl sm:text-3xl">Before you continue</h2>
        <p className="mt-3 text-[13px] leading-relaxed text-slate">Cribb is a non-custodial interface to experimental, unaudited smart contracts on Gno.land (Gno Mainnet and the Onyx testnet). On Gno Mainnet they use real GNOT. It does not hold your assets or give financial advice. Contracts can fail, oracles can misreport, and you can lose everything you supply or deposit.</p>
        <p className="mt-2 text-[13px] leading-relaxed text-slate">Check every wallet approval before you sign. On-chain transactions cannot be reversed.</p>
        <label className="mt-4 flex cursor-pointer gap-3 rounded-xl bg-paper p-3 text-[13px] leading-snug">
          <input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#11151C]" />
          <span>I understand the risks, I’m not subject to sanctions, and I’m responsible for using Cribb lawfully where I am.</span>
        </label>
        <Btn disabled={!ok} onClick={onOk} className="mt-4 w-full !py-2.5">Continue</Btn>
      </div>
    </div>)
}


function TxStatus({ tx }) {
  if (!tx) return null
  const link = h => { const u = txUrl(NETWORKS[tx.network] || getActiveNetwork(), encodeURIComponent(h)); return u ? <a href={u} target="_blank" rel="noreferrer" className="underline">view</a> : null }
  const label = tx.label ? `${tx.label}: ` : ''
  if (tx.phase === 'signing') return <p role="status" className="mt-3 text-sm text-slate">{label}Confirm in Adena…</p>
  if (tx.phase === 'pending') return <p role="status" className="mt-3 text-sm text-slate">{label}Pending — waiting for on-chain confirmation. <span className="font-mono">{tx.hash?.slice(0, 10)}…</span> {link(tx.hash)}</p>
  if (tx.phase === 'confirmed') return <p role="status" className="mt-3 rounded-lg bg-lime/20 px-3 py-2 text-sm">{label}Confirmed on-chain. <span className="font-mono">{tx.hash?.slice(0, 10)}…</span> {link(tx.hash)}</p>
  if (tx.phase === 'rejected') return <p role="alert" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{label}Rejected in wallet — nothing was sent.</p>
  if (tx.phase === 'unconfirmed') return <p role="alert" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{tx.message} Do not retry until you have checked the explorer. {tx.hash && link(tx.hash)}</p>
  return <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{label}Failed: {tx.message}</p>
}
// Runs a (possibly multi-step) transaction flow and maps results to UI states. Success is shown only after chain confirmation.
async function runTx(steps, setTx) {
  for (const [label, fn] of steps) {
    try { await fn(st => setTx({ ...st, label })) }
    catch (e) {
      const kind = e instanceof WalletError ? e.kind : e instanceof Unavailable ? 'unavailable' : 'failed'
      setTx({ phase: kind === 'rejected' ? 'rejected' : kind === 'unconfirmed' ? 'unconfirmed' : 'failed', message: e.message, label })
      return false
    }
  }
  return true
}

const OFF_KEY = 'cribb-wallet-off'
const short = a => `${a.slice(0, 6)}…${a.slice(-4)}`

// WalletConnect-style account menu: address (copy), balance (refresh), network status + switch, disconnect.
function WalletMenu({ wallet, net, network, choose, switchNet, refresh, disconnect }) {
  const [open, setOpen] = useState(false), [copied, setCopied] = useState(false), [busy, setBusy] = useState('')
  useEffect(() => {
    if (!open) return
    const esc = e => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc)
  }, [open])
  const ok = !net || net.ok
  const copy = async () => { try { await navigator.clipboard.writeText(wallet.address); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch {} }
  const doRefresh = async () => { setBusy('refresh'); try { await refresh() } finally { setBusy('') } }
  const doSwitch = async () => { setBusy('switch'); try { await switchNet() } finally { setBusy('') } }
  const bal = wallet.balance == null ? '—' : formatUnits(wallet.balance, 6, 2)
  const balUsd = usdLine(wallet.balance, 6, gnotUsd(useUsdPrices()))
  const row = 'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-paper'
  return (
    <div className="relative">
      <button onClick={() => setOpen(o => !o)} aria-haspopup="dialog" aria-expanded={open}
        className="flex items-center gap-2 rounded-full bg-paper py-1.5 pl-2.5 pr-3 font-mono text-xs transition hover:ring-1 hover:ring-obsidian/30 sm:py-2 sm:pl-3 sm:pr-4 sm:text-sm">
        <span className={`h-2 w-2 shrink-0 rounded-full ${ok ? 'bg-lime ring-1 ring-obsidian/30' : 'bg-amber-500'}`} />
        <span>{short(wallet.address)}</span>
        <span className="hidden text-slate sm:inline">· {bal} GNOT{balUsd ? ` (≈ ${balUsd})` : ''}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className={`transition ${open ? 'rotate-180' : ''}`}><path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </button>
      {open && <>
        <button aria-label="Close wallet menu" onClick={() => setOpen(false)} className="fixed inset-0 z-40 cursor-default bg-obsidian/20 sm:bg-transparent" />
        <div role="dialog" aria-label="Wallet" className="fixed inset-x-3 top-16 z-50 max-h-[calc(100svh-5rem)] overflow-y-auto sm:max-h-none rounded-2xl border border-obsidian/10 bg-white p-2 text-left shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80">
          <div className="px-3 pb-1 pt-2 text-xs text-slate">Adena wallet</div>
          <button onClick={copy} className={row} title="Copy address">
            <span className="min-w-0 break-all font-mono text-[13px]">{wallet.address}</span>
            <span className="shrink-0 rounded-full border border-obsidian/15 px-2.5 py-1 text-xs">{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <div className="mx-3 my-1 flex items-end justify-between gap-3 border-t border-obsidian/10 pt-3 pb-2">
            <div><div className="text-xs text-slate">Balance</div>
              <div className="display mt-0.5 text-3xl" style={{ fontVariantNumeric: 'tabular-nums' }}>{bal}<span className="ml-1.5 font-mono text-xs font-normal normal-case tracking-normal text-slate">GNOT</span></div></div>
            <button onClick={doRefresh} disabled={!!busy} className="rounded-full border border-obsidian/15 px-3 py-1.5 text-xs transition hover:border-obsidian disabled:opacity-50">{busy === 'refresh' ? 'Refreshing…' : 'Refresh'}</button>
          </div>
          <div className="mx-3 border-t border-obsidian/10 py-3">
            <div className="mb-3 sm:hidden"><NetworkSwitch network={network} choose={choose} /></div>
            <div className="flex items-center justify-between gap-3 text-sm">
              <div><div className="text-xs text-slate">Network</div>
                <div className="mt-0.5 font-mono text-[13px]">{wallet.chainId || 'unknown'}{net?.walletNetwork ? ` · ${net.walletNetwork.name}` : ' · unsupported'}</div></div>
              <span className={`rounded-full px-2.5 py-1 text-xs ${ok ? 'bg-lime/30' : 'bg-amber-100 text-amber-900'}`}>{ok ? 'Matches app' : net?.reason === 'unsupported' ? 'Unsupported' : 'Mismatch'}</span>
            </div>
            <button onClick={doSwitch} disabled={ok || !!busy} className="mt-3 w-full rounded-full bg-lime px-4 py-2.5 text-sm font-semibold text-obsidian transition hover:brightness-95 active:scale-[.98] disabled:cursor-not-allowed disabled:bg-paper disabled:text-slate disabled:active:scale-100">
              {busy === 'switch' ? 'Switching…' : ok ? `On ${network.name}` : `Switch Adena to ${network.short}`}</button>
          </div>
          <button onClick={() => { setOpen(false); disconnect() }} className={`${row} mt-1 border-t border-obsidian/10 font-medium text-red-700 hover:bg-red-50`}>Disconnect</button>
        </div>
      </>}
    </div>)
}

function NetworkSwitch({ network, choose, className = '' }) {
  return (
    <div role="group" aria-label="Network" className={`inline-flex rounded-full border border-obsidian/15 p-0.5 font-mono text-[11px] ${className}`}>
      {NETWORK_LIST.map(n => (
        <button key={n.id} type="button" aria-pressed={network.id === n.id} onClick={() => choose(n.id)} title={`${n.name} · ${n.chainId}`}
          className={`whitespace-nowrap rounded-full px-2.5 py-1 transition ${network.id === n.id ? (n.isTestnet ? 'bg-paper text-obsidian ring-1 ring-obsidian/30' : 'bg-obsidian text-lime') : 'text-slate hover:text-obsidian'}`}>
          {n.short}{network.id === n.id ? ` · ${n.chainId}` : ''}
        </button>))}
    </div>)
}

function Header({ view, wallet, net, network, choose, connect, switchNet, refresh, disconnect, err }) {
  const tabs = [['markets', 'Markets'], ['create', 'Create a Cribb']]
  const bad = wallet && net && !net.ok
  return (
    <header className="sticky top-0 z-40 border-b border-obsidian/10 bg-white" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 md:h-16 md:gap-4 md:px-8">
        <a href="#/" className="display text-xl md:text-2xl">Cribb</a>
        <nav className="ml-2 hidden gap-1 md:flex">{[...tabs.map(([k, l]) => [`#/app/${k}`, l, view === k || (k === 'markets' && view === 'vault')]), ['#/docs', 'Docs', false]].map(([h, l, on]) => (
          <a key={h} href={h} className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${on ? 'bg-obsidian text-white' : 'text-slate hover:bg-paper hover:text-obsidian'}`}>{l}</a>))}</nav>
        <div className="hidden sm:block"><NetworkSwitch network={network} choose={choose} /></div>
        <div className="ml-auto flex min-w-0 items-center gap-1 text-right">
          {wallet ? <WalletMenu wallet={wallet} net={net} network={network} choose={choose} switchNet={switchNet} refresh={refresh} disconnect={disconnect} />
            : <Btn onClick={connect} className="!px-4 !py-2 !text-[13px]">Connect Adena</Btn>}
          <MenuButton top="top-[calc(3.5rem+env(safe-area-inset-top))]" active={view === 'create' ? 'create' : 'markets'}>
            {!wallet && <div className="text-left sm:hidden"><div className="mb-2 text-xs text-slate">Network</div><NetworkSwitch network={network} choose={choose} /></div>}
          </MenuButton>
        </div>
      </div>
      {!network.isTestnet && <div className="bg-obsidian px-4 py-1.5 text-center text-xs text-lime">{network.name} · transactions use real GNOT · Cribb is unaudited</div>}
      {(err || bad) && <div role="alert" className="bg-amber-50 px-4 py-2 text-center text-xs text-amber-900 sm:text-sm">{bad ? net.message : err}{bad && (net.reason === 'wallet' || net.reason === 'unsupported') && <button onClick={switchNet} className="ml-3 underline">Switch Adena to {network.short}</button>}</div>}
    </header>)
}

const Oracle = ({ m }) => <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 font-sans text-xs ${m.tripped ? 'bg-red-100 text-red-800' : m.paused || m.oracleUsable !== true ? 'bg-amber-100 text-amber-900' : 'bg-lime/30'}`}>{oracleLabel(m)}</span>

function Markets({ markets, state, network, initialQ = '' }) {
  const [q, setQ] = useState(initialQ)
  const prices = useUsdPrices(), gUsd = gnotUsd(prices)
  // Display-only per-market figures: collateral reference price, available GNOT in USD, collateral locked (+USD).
  const fig = m => { const s = stats(m), cu = collateralUsd(prices, m), d = uiDec(m)
    const lockedOk = m.totalCollateral != null && d != null
    return { price: cu == null ? '—' : fmtUsd(cu), availUsd: gUsd == null ? null : fmtUsd(s.avail * gUsd),
      locked: lockedOk ? `${formatUnits(m.totalCollateral, d, 2)} ${m.sym}` : '—', lockedUsd: lockedOk ? usdLine(m.totalCollateral, d, cu) : null } }
  const rows = markets.filter(m => m.sym.toLowerCase().includes(q.trim().toLowerCase()))
  const sum = k => markets.reduce((a, m) => a + m[k], 0)
  const none = markets.length === 0
  const ok = state.status === 'ok'
  return (
    <div className="space-y-5 md:space-y-6">
      <h1 className="display text-4xl sm:text-5xl md:text-6xl">Isolated markets</h1>
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 md:gap-4">
        <Stat label="Total supplied" value={!ok || none ? '—' : f2(sum('supplied'))} unit="GNOT" sub={!ok || none || gUsd == null ? null : `≈ ${fmtUsd(sum('supplied') * gUsd)}`} />
        <Stat label="Total borrowed" value={!ok || none ? '—' : f2(sum('borrowed'))} unit="GNOT" sub={!ok || none || gUsd == null ? null : `≈ ${fmtUsd(sum('borrowed') * gUsd)}`} />
        <div className="sm:col-span-2 md:col-span-1"><Stat label="Cribbs" value={ok ? markets.length : '—'} /></div>
      </div>
      {none ? (
        <Card className="py-12 text-center"><div className="display text-2xl sm:text-3xl">{state.status === 'loading' ? 'Loading markets…' : ok ? `No markets on ${network.name} yet` : state.pending ? `${network.name} deployment pending` : 'Markets unavailable'}</div>
          <p className="mx-auto mt-2 max-w-md break-words text-sm text-slate sm:text-base">{state.status === 'loading' ? `Reading the ${network.name} realm.` : ok ? 'Once a market is created it will appear here.' : state.reason}</p>
          {ok && <div className="mt-6 flex justify-center gap-3"><Btn onClick={() => go('#/app/create')}>Create a Cribb</Btn></div>}</Card>
      ) : (
        <Card className="!p-0">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4">
            <span className="shrink-0 font-mono text-xs text-slate sm:text-sm">{rows.length} market{rows.length === 1 ? '' : 's'}</span>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Filter markets" aria-label="Filter markets" className="min-w-0 flex-1 rounded-full border border-obsidian/15 bg-paper px-4 py-2 text-base outline-none focus:border-obsidian sm:max-w-xs sm:flex-none sm:text-sm" />
          </div>

          {/* Phones + tablets: one card per market so every figure is visible without side-scrolling */}
          <div className="grid gap-3 border-t border-obsidian/10 p-3 sm:grid-cols-2 sm:p-4 lg:hidden">{rows.map(m => { const s = stats(m), x = fig(m); return (
            <a key={m.id} href={`#/app/vault/${m.id}`} className="block min-w-0 rounded-xl border border-obsidian/10 bg-white p-4 transition hover:border-obsidian/40 active:bg-paper">
              <div className="flex items-center gap-3">
                <Pair a={m.sym} b="GNOT" size={28} />
                <div className="min-w-0 flex-1">
                  <div className="break-words font-semibold leading-tight">{m.sym} / GNOT</div>
                  <div className="mt-1"><Oracle m={m} /></div>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-obsidian/10 pt-4 font-mono text-sm">
                {[['Price', x.price, null], ['LTV / Liq.', `${pct(m.ltv)} / ${pct(m.liq)}`, null], ['Available', f2(s.avail) + ' GNOT', x.availUsd], ['Collateral locked', x.locked, x.lockedUsd], ['Supply APR', pct(s.s), null], ['Borrow APR', pct(s.b), null]].map(([l, v, u]) => <div key={l} className="min-w-0"><dt className="font-sans text-xs text-slate">{l}</dt><dd className="mt-0.5 break-words leading-snug">{v}</dd>{u && <dd className="font-sans text-xs text-slate">≈ {u}</dd>}</div>)}
              </dl>
              <div className="mt-4 flex items-center justify-between border-t border-obsidian/10 pt-3 text-sm font-semibold">Open Vault <span aria-hidden="true">→</span></div>
            </a>) })}</div>

          {/* Desktop: full table */}
          <div className="hidden overflow-x-auto lg:block"><table className="w-full text-left text-sm">
            <thead className="text-slate"><tr>{['Collateral / Loan', 'Price', 'LTV / Liq.', 'Supply APR', 'Borrow APR', 'Available', 'Collateral locked', 'Oracle', ''].map((h, i) => <th key={i} className="whitespace-nowrap px-5 py-4 font-medium">{h}</th>)}</tr></thead>
            <tbody className="font-mono">{rows.map(m => { const s = stats(m), x = fig(m); return (
              <tr key={m.id} onClick={() => go(`#/app/vault/${m.id}`)} className="cursor-pointer border-t border-obsidian/10 transition hover:bg-paper">
                <td className="px-5 py-4 font-sans font-semibold"><span className="flex items-center gap-3 whitespace-nowrap"><Pair a={m.sym} b="GNOT" size={32} />{m.sym} / GNOT</span></td><td className="whitespace-nowrap px-5 py-4">{x.price}</td><td className="whitespace-nowrap px-5 py-4">{pct(m.ltv)} / {pct(m.liq)}</td>
                <td className="px-5 py-4">{pct(s.s)}</td><td className="px-5 py-4">{pct(s.b)}</td><td className="whitespace-nowrap px-5 py-4">{f2(s.avail)}{x.availUsd && <div className="font-sans text-xs text-slate">≈ {x.availUsd}</div>}</td><td className="whitespace-nowrap px-5 py-4">{x.locked}{x.lockedUsd && <div className="font-sans text-xs text-slate">≈ {x.lockedUsd}</div>}</td>
                <td className="px-5 py-4 font-sans"><Oracle m={m} /></td>
                <td className="whitespace-nowrap px-5 py-4 font-sans font-semibold">Open Vault →</td></tr>) })}</tbody>
          </table></div>{rows.length === 0 && <p className="px-5 pb-6 text-center text-slate">No markets match “{q}”.</p>}</Card>)}
    </div>)
}

function Vault({ m, wallet, net, network, refreshWallet, refreshMarkets }) {
  const [pos, setPos] = useState({ status: 'idle' })       // on-chain position via PositionJSON
  const [tab, setTab] = useState('Supply'), [out, setOut] = useState(false), [amt, setAmt] = useState(''), [borrower, setBorrower] = useState('')
  const [ack, setAck] = useState(false), [tx, setTx] = useState(null)
  const caps = capabilities(), ready = !!wallet && net?.ok
  const busy = tx && (tx.phase === 'signing' || tx.phase === 'pending')
  useEffect(() => {
    if (!wallet) return setPos({ status: 'idle' })
    let live = true
    setPos({ status: 'loading' })
    fetchPosition(network, m.id, wallet.address).then(v => live && setPos({ status: 'ok', v })).catch(e => live && setPos({ status: 'unavailable', reason: e.message }))
    return () => { live = false }
  }, [network, m.id, wallet, m.totalBorrowAssets, m.totalSupplyAssets])

  const s = stats(m)
  const prices = useUsdPrices(), gUsd = gnotUsd(prices), cUsd = collateralUsd(prices, m)
  // Collateral decimals come from the market config (Stage B); uiDec only rescales wugnot (0 decimals, 1 unit = 1 ugnot) for display and typing. Without any (Stage A realm) amounts are base units.
  const dec = tab === 'Collateral' ? (uiDec(m) ?? 0) : 6
  const units = parseUnits(amt, dec)
  const tone = h => h < 1.05 ? '#DC2626' : h < 1.5 ? '#F59E0B' : '#B8F328'
  const writeKey = tab === 'Supply' ? (out ? 'withdraw' : 'supply') : tab === 'Collateral' ? (out ? 'withdrawCollateral' : 'depositCollateral') : tab === 'Borrow' ? 'borrow' : tab === 'Repay' ? 'repay' : 'liquidate'
  // Supply/withdraw/borrow guards come from the realm's Preview* views (0.5% tolerance). Liquidation has no preview view,
  // so it is sent with minCollateralOut 0 only after the user acknowledges it (GAPS.liquidationGuard).
  const needsAck = writeKey === 'liquidate'
  // Exact: borrow shares come straight from PositionJSON. A position without debt may always take its collateral back
  // (contract rule), so neither pause nor oracle state blocks that exit. Unknown (position not loaded) -> null.
  const hasDebt = pos.status === 'ok' ? pos.v.borrowShares > 0n : null
  const bad = !ready ? (wallet ? (net?.reason === 'unsupported' ? 'Unsupported wallet network' : `Wallet not on ${network.name}`) : 'Connect Adena first') : !caps[writeKey] ? 'Realm function unavailable' : oracleActionBlock(writeKey, m, hasDebt) ? oracleActionBlock(writeKey, m, hasDebt)
    : m.paused && ['supply', 'borrow', 'depositCollateral', 'withdrawCollateral'].includes(writeKey) && !(writeKey === 'withdrawCollateral' && hasDebt === false) ? 'Market is paused'
    : m.badDebt > 0n && ['supply', 'borrow', 'depositCollateral'].includes(writeKey) ? 'Market carries bad debt'
    : !(units && units > 0n) ? 'Enter an amount'
    : tab === 'Liquidate' && !/^g1[0-9a-z]{30,}$/.test(borrower.trim()) ? 'Enter the borrower address'
    : ['supply', 'repay', 'liquidate'].includes(writeKey) && wallet.balance != null && units > wallet.balance ? 'Insufficient GNOT balance'
    : writeKey === 'withdraw' && units > BigInt(m.totalSupplyAssets) ? 'Exceeds market supply'
    : writeKey === 'borrow' && units > BigInt(m.totalSupplyAssets > m.totalBorrowAssets ? m.totalSupplyAssets - m.totalBorrowAssets : 0n) ? 'Exceeds available liquidity'
    : needsAck && !ack ? 'Acknowledge the slippage notice' : null

  async function run() {
    setTx(null)
console.log('[Cribb submit]', { network: network.id, tab, out, writeKey, amount: String(units), marketId: m.id })
    if (getActiveNetwork().id !== network.id) return setTx({ phase: 'failed', message: 'The selected network changed while this form was open. Nothing was sent.' })
    const amount = units ?? 0n
    const p = { marketId: m.id, amount, borrower: borrower.trim(), minShares: 0n, maxShares: MAX_U64, maxDebtShares: MAX_U64, minCollateralOut: 0n }
    try {
      if (writeKey === 'supply') p.minShares = (await previewShares(network, 'supply', m.id, amount)) * 9950n / 10000n
      if (writeKey === 'withdraw') { const x = await previewShares(network, 'withdraw', m.id, amount); p.maxShares = (x * 10050n + 9999n) / 10000n }
      if (writeKey === 'borrow') { const x = await previewShares(network, 'borrow', m.id, amount); p.maxDebtShares = (x * 10050n + 9999n) / 10000n }
    } catch (e) {
      if (m.dec != null) return setTx({ phase: 'failed', message: `Could not compute the slippage guard: ${e.message}` })   // Stage B realm: never fall back to "no guard" silently
    }
    const steps = []
    if (tab === 'Collateral' && !out) {
      let spender = ''
      try { spender = await verifiedRealmAddress(network) } catch (e) { return setTx({ phase: 'failed', message: `Cannot verify the ${network.name} Cribb realm address, so the GRC20 approval was not sent: ${e.message}` }) }
      steps.push(['Approve collateral', cb => approveCollateral(network, m.path, spender, amount, cb)])
    }
    steps.push([tab, cb => writeTx(network, writeKey, p, cb)])
    if (await runTx(steps, setTx)) { setAmt(''); await Promise.all([refreshWallet(), refreshMarkets()]) }
  }
  const inp = 'w-full rounded-xl border border-obsidian/15 bg-white px-4 py-3 font-mono text-base outline-none transition focus:border-obsidian focus:ring-2 focus:ring-lime'
  const dash = '—'
  const chips = [...(hasCfg(m) ? [`Max LTV ${pct(m.ltv)}`, `Liq. threshold ${pct(m.liq)}`, `Liq. bonus ${pct(m.bonus)}`, `Kink ${pct(m.kink)}`] : ['Risk parameters not exposed by realm']), ...(cUsd != null ? [`${m.sym} ${fmtUsd(cUsd)} · GnoSwap reference`] : []), m.price != null ? `On-chain oracle ${m.oracleUsable === false ? 'not usable' : m.oracleUsable ? 'usable' : 'unchecked'}` : 'No oracle price yet',
    m.paused && 'PAUSED', m.badDebt > 0n && `Bad debt ${formatUnits(m.badDebt, 6)} GNOT`, `Collateral ${m.path}`].filter(Boolean)
  return (
    <div className="space-y-5 md:space-y-6">
      <a href="#/app/markets" className="inline-block py-1 text-sm text-slate hover:text-obsidian">← Markets</a>
      <div className="min-w-0"><div className="flex items-center gap-3 md:gap-4"><Pair a={m.sym} b="GNOT" size={36} /><div className="min-w-0"><div className="font-mono text-xs text-slate">Cribb #{m.id}</div><h1 className="display break-words text-3xl sm:text-4xl md:text-5xl">{m.sym} / GNOT</h1></div></div>
        <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[11px] sm:gap-2 sm:text-xs">{chips.map(t => <span key={t} className="max-w-full break-all rounded-full border border-obsidian/15 px-2.5 py-1 sm:px-3">{t}</span>)}</div>
      </div>
      <div className="grid gap-5 md:gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 md:space-y-6 lg:col-span-2">
          <Card><h2 className="display text-2xl sm:text-3xl">Market</h2>
            <div className="mt-4 grid grid-cols-2 gap-4 font-mono sm:grid-cols-4">
              {[['Supplied', formatUnits(m.totalSupplyAssets, 6), 'GNOT', usdLine(m.totalSupplyAssets, 6, gUsd)], ['Borrowed', formatUnits(m.totalBorrowAssets, 6), 'GNOT', usdLine(m.totalBorrowAssets, 6, gUsd)], ['Available', f2(s.avail), 'GNOT', gUsd == null ? null : fmtUsd(s.avail * gUsd)], ['Reserves', formatUnits(m.reserves, 6), 'GNOT', usdLine(m.reserves, 6, gUsd)]].map(([l, v, u, d]) => <div key={l} className="min-w-0"><div className="font-sans text-xs text-slate sm:text-sm">{l}</div><div className="break-words text-base sm:text-xl">{v} <span className="text-xs text-slate sm:text-sm">{u}</span></div>{d && <div className="font-sans text-xs text-slate">≈ {d}</div>}</div>)}</div></Card>
          <Card><h2 className="display text-2xl sm:text-3xl">Your position</h2>
            {(() => {
              const v = pos.status === 'ok' ? pos.v : null
              const hf = v && v.healthFactorWad != null ? Number(v.healthFactorWad) / 1e18 : null
              const cdec = uiDec(m) ?? 0
              const cells = [['Supplied', v ? formatUnits(v.supplyAssets, 6) : dash, 'GNOT', v ? usdLine(v.supplyAssets, 6, gUsd) : null], ['Collateral', v ? formatUnits(v.collateral, cdec) : dash, m.sym, v ? usdLine(v.collateral, cdec, cUsd) : null], ['Debt', v && v.debtAssets != null ? formatUnits(v.debtAssets, 6) : dash, 'GNOT', v && v.debtAssets != null ? usdLine(v.debtAssets, 6, gUsd) : null]]
              return <>
                <div className="mt-4 grid grid-cols-2 gap-4 font-mono sm:grid-cols-3">{cells.map(([l, x, u, d]) => <div key={l} className="min-w-0"><div className="font-sans text-xs text-slate sm:text-sm">{l}</div><div className="break-words text-lg sm:text-2xl">{x} <span className="text-xs text-slate sm:text-sm">{u}</span></div>{d && <div className="font-sans text-xs text-slate">≈ {d}</div>}</div>)}</div>
                <div className="mt-6"><div className="flex justify-between gap-3 text-sm"><span className="text-slate">Health factor</span><span className="font-mono">{v && v.debtAssets === 0n ? 'no debt' : hf == null ? dash : hf.toFixed(2)}</span></div>
                  <div className="mt-2 h-3 overflow-hidden rounded-full bg-obsidian/10"><div className="h-full rounded-full" style={{ width: `${hf == null ? 0 : Math.min(100, (hf / 2) * 100)}%`, background: tone(hf ?? 2) }} /></div>
                  <div className="mt-1 text-xs text-slate">collateral value × liq. threshold ÷ debt · below 1.00 is liquidatable{v && v.liquidatable ? ' · THIS POSITION IS LIQUIDATABLE' : ''}</div></div>
                {pos.status === 'idle' && <p className="mt-4 text-sm text-slate">Connect your wallet to see your position.</p>}
                {pos.status === 'unavailable' && <p className="mt-4 text-sm text-slate">Position unavailable: {pos.reason}</p>}
                {v && !v.priceUsable && <p className="mt-4 text-sm text-slate">No usable oracle price right now, so health factor and borrowing power are not shown.</p>}</>
            })()}</Card>
          <Card><h2 className="display text-2xl sm:text-3xl">Interest rate curve</h2>
            {hasCfg(m) ? <><div className="mt-3"><RateCurve m={m} u={s.u} /></div><div className="font-mono text-xs text-slate sm:text-sm">Utilization {pct(s.u)} · Borrow {pct(s.b)} · Supply {pct(s.s)}</div></>
              : <><div className="mt-3 font-mono text-xs text-slate sm:text-sm">Utilization {pct(s.u)} (from supplied/borrowed totals)</div><p className="mt-2 text-sm text-slate">Rate curve unavailable: this realm does not export the market configuration (Stage A realm).</p></>}</Card>
        </div>
        <Card className="h-fit">
          <div role="tablist" aria-label="Action" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto rounded-full bg-paper p-1">{['Supply', 'Collateral', 'Borrow', 'Repay', 'Liquidate'].map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={e => { setTab(t); setOut(false); setAmt(''); setTx(null); e.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' }) }} className={`shrink-0 flex-1 whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-medium transition active:scale-95 ${tab === t ? 'bg-obsidian text-white shadow-sm' : 'text-slate hover:bg-white hover:text-obsidian'}`}>{t}</button>)}</div>
          {(tab === 'Supply' || tab === 'Collateral') && <div role="group" className="mt-4 inline-flex rounded-full border border-obsidian/15 p-0.5 text-[13px]">{[false, true].map(o => <button key={String(o)} aria-pressed={out === o} onClick={() => setOut(o)} className={`rounded-full px-4 py-1.5 transition ${out === o ? 'bg-lime font-semibold text-obsidian' : 'text-slate hover:text-obsidian'}`}>{tab === 'Supply' ? (o ? 'Withdraw' : 'Supply') : (o ? 'Withdraw' : 'Deposit')}</button>)}</div>}
          {tab === 'Liquidate' && <label className="mt-4 block text-xs text-slate sm:text-sm">Borrower address
            <input value={borrower} onChange={e => setBorrower(e.target.value)} placeholder="g1…" className={`${inp} mt-1 !text-sm`} /></label>}
          <label className="mt-4 block text-xs text-slate sm:text-sm">Amount ({tab === 'Collateral' ? (uiDec(m) != null ? m.sym : `${m.sym}, base units`) : 'GNOT'})
            <input value={amt} onChange={e => setAmt(e.target.value)} inputMode="decimal" placeholder={tab === 'Collateral' ? '0' : '0.0'} className={`${inp} mt-1`} /></label>
          {units > 0n && (() => { const d = usdLine(units, dec, tab === 'Collateral' ? cUsd : gUsd); return d ? <p className="mt-1 font-mono text-xs text-slate">≈ {d}</p> : null })()}
          {amt && !units && <p className="mt-1 text-xs text-red-700">Enter a valid amount{dec ? ` with at most ${dec} decimals` : ' (whole number)'}.</p>}
          <div className="mt-2 font-mono text-xs text-slate">{['supply', 'repay', 'liquidate'].includes(writeKey) ? `Wallet: ${wallet?.balance == null ? dash : formatUnits(wallet.balance, 6)} GNOT` : ''}</div>
          {tab === 'Repay' && <p className="mt-3 text-xs text-slate">Attach what you want to repay; the realm applies up to your debt and refunds any excess. </p>}
          {tab === 'Repay' && pos.status === 'ok' && pos.v.debtAssets != null && pos.v.debtAssets > 0n && <button type="button" onClick={() => setAmt(formatUnits(pos.v.debtAssets + pos.v.debtAssets / 1000n + 1000n, 6, 6))} className="mt-2 rounded-full border border-obsidian/15 px-3 py-1.5 text-left text-xs transition hover:border-obsidian active:scale-[.98]">Fill full debt (+0.1% buffer for interest; the excess is refunded)</button>}
          {tab === 'Liquidate' && <p className="mt-3 text-xs text-slate">Permissionless: the realm repays up to the attached GNOT only if the borrower is liquidatable (50% close factor), and sends you their collateral plus bonus. Requires a direct wallet call.</p>}
          {needsAck && <label className="mt-4 flex gap-2 rounded-lg bg-paper p-3 text-xs"><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} className="mt-0.5 accent-[#11151C]" /><span>{GAPS.liquidationGuard} I accept that this transaction is sent without a collateral guard.</span></label>}
          <div className="mt-5 flex items-center justify-between gap-3 text-xs"><span className="text-slate">You will sign on</span><span className={`rounded-full px-2.5 py-1 font-mono ${network.isTestnet ? 'bg-paper' : 'bg-obsidian text-lime'}`}>{network.name} · {network.chainId}</span></div>
          <Btn onClick={run} disabled={busy || !!bad} className="mt-2 w-full">{busy ? (tx.phase === 'signing' ? 'Confirm in Adena…' : 'Waiting for confirmation…') : bad || (tab === 'Supply' ? (out ? 'Withdraw GNOT' : 'Supply GNOT') : tab === 'Collateral' ? (out ? 'Withdraw collateral' : 'Deposit collateral') : tab === 'Borrow' ? 'Borrow GNOT' : tab === 'Repay' ? 'Repay' : 'Liquidate')}</Btn>
          <TxStatus tx={tx} />
        </Card>
      </div>
    </div>)
}

function Field({ f, set, k, label, suffix }) {
  return <label className="block min-w-0 text-xs text-slate sm:text-sm">{label}<div className="relative mt-1"><input value={f[k]} onChange={set(k)} inputMode="decimal" className={`w-full min-w-0 rounded-xl border border-obsidian/15 py-3 pl-4 font-mono text-base text-obsidian outline-none transition focus:border-obsidian focus:ring-2 focus:ring-lime ${suffix ? (suffix.length > 3 ? 'pr-16' : 'pr-9') : 'pr-4'}`} />{suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate sm:text-sm">{suffix}</span>}</div></label>
}

function Create({ wallet, net, network }) {
  const [tx, setTx] = useState(null)
  const caps = capabilities()
  const [f, setF] = useState({ path: '', dec: 6, ltv: 70, liq: 80, bonus: 5, base: 2, sl: 6, sh: 60, kink: 80, q: 3, rf: '', age: '', jump: '', mind: '' })
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const n = k => parseFloat(f[k]) || 0
  const errs = [
    !validTokenKey(f.path.trim()) && 'Enter the GRC20 registry key: realm path, a dot, then the symbol (gno.land/r/…/token.SYMBOL)',
    (!Number.isInteger(n('dec')) || n('dec') < 0 || n('dec') > 18) && 'Collateral decimals must be a whole number 0–18 and equal the token\'s own decimals',
    (n('ltv') <= 0 || n('ltv') > 85) && 'Max LTV must be 1–85%',
    n('liq') <= n('ltv') && 'Liquidation threshold must be above Max LTV',
    (n('bonus') < 1 || n('bonus') > 15) && 'Liquidation bonus must be 1–15%',
    n('liq') * (1 + n('bonus') / 100) > 100 && 'Unsafe: threshold × (1 + bonus) must be ≤ 100%',
    (n('kink') <= 0 || n('kink') >= 100) && 'Kink must be between 0 and 100%',
    (n('q') < 1 || n('q') > 32) && 'Oracle quorum must be 1–32',
    // Remaining RiskConfig fields the realm requires (pcribb.ValidateRiskConfig)
    n('base') + n('sl') + n('sh') > 1000 && 'Base + slope low + slope high must be ≤ 1000% APR',
    (f.rf === '' || n('rf') < 0 || n('rf') > 50) && 'Reserve factor must be 0–50%',
    (!(n('age') >= 1) || !Number.isInteger(n('age'))) && 'Max price age must be a whole number of blocks ≥ 1',
    (n('jump') <= 0 || n('jump') > 100) && 'Max price jump must be above 0% and at most 100%',
    (!(parseUnits(String(f.mind), 6) > 0n)) && 'Minimum debt must be a positive GNOT amount',
  ].filter(Boolean)
  const bps = k => Math.round(n(k) * 100)
  const busy = tx && (tx.phase === 'signing' || tx.phase === 'pending')
  const ready = !!wallet && !!net?.ok
  async function submit() {
    setTx(null)
    await runTx([['Create market', cb => writeTx(network, 'createMarket', { path: f.path.trim(), dec: n('dec'), ltvBps: bps('ltv'), liqBps: bps('liq'), bonusBps: bps('bonus'), baseBps: bps('base'), slopeLowBps: bps('sl'), slopeHighBps: bps('sh'), kinkBps: bps('kink'), quorum: Number(f.q), reserveFactorBps: bps('rf'), maxPriceAgeBlocks: Number(f.age), maxPriceJumpBps: bps('jump'), minDebtUgnot: parseUnits(String(f.mind), 6) }, cb)]], setTx)
  }
  const fld = { f, set }
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="display text-4xl sm:text-5xl md:text-6xl">Create a Cribb</h1>
      <p className="text-sm text-slate sm:text-base">Launch a permissionless isolated market for any GRC20 collateral, borrowed against GNOT.</p>
      <Card className="space-y-4">
        <Field {...fld} k="path" label="GRC20 registry key (realm path.SYMBOL)" />
        <Field {...fld} k="dec" label="Collateral decimals (must match the token)" />
        <div className="grid grid-cols-3 gap-2 sm:gap-4"><Field {...fld} k="ltv" label="Max LTV" suffix="%" /><Field {...fld} k="liq" label="Liq. threshold" suffix="%" /><Field {...fld} k="bonus" label="Liq. bonus" suffix="%" /></div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"><Field {...fld} k="base" label="Base APR" suffix="%" /><Field {...fld} k="sl" label="Slope low" suffix="%" /><Field {...fld} k="sh" label="Slope high" suffix="%" /><Field {...fld} k="kink" label="Kink" suffix="%" /></div>
        <Field {...fld} k="q" label="Min oracle quorum (1–32)" />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"><Field {...fld} k="rf" label="Reserve factor" suffix="%" /><Field {...fld} k="age" label="Max price age" suffix="blocks" /><Field {...fld} k="jump" label="Max price jump" suffix="%" /><Field {...fld} k="mind" label="Min debt" suffix="GNOT" /></div>
      </Card>
      <div className={`break-words rounded-xl px-4 py-3 text-xs sm:text-sm ${errs.length ? 'bg-red-50 text-red-800' : 'bg-lime/20'}`}>
        {errs.length ? errs.map(e => <div key={e}>• {e}</div>) : <>Solvency check passed: {n('liq')}% × (1 + {n('bonus')}%) = {(n('liq') * (1 + n('bonus') / 100)).toFixed(1)}% ≤ 100%</>}</div>
      <div className="flex items-center justify-between gap-3 text-xs"><span className="text-slate">You will sign on</span><span className={`rounded-full px-2.5 py-1 font-mono ${network.isTestnet ? 'bg-paper' : 'bg-obsidian text-lime'}`}>{network.name} · {network.chainId}</span></div>
      <Btn onClick={submit} disabled={!!errs.length || !ready || busy || !caps.createMarket} className="w-full">{!wallet ? 'Connect Adena to deploy' : !ready ? `Wallet not on ${network.name}` : !caps.createMarket ? 'Realm function unavailable' : busy ? 'Waiting for confirmation…' : 'Deploy isolated Cribb'}</Btn>
      {!caps.createMarket && <p className="text-sm text-slate">Market creation is unavailable: this realm does not export CreateMarketSimple.</p>}
      <TxStatus tx={tx} />
    </div>)
}


// Re-read the already-authorised Adena account without prompting (used on load / wallet events).
async function adenaConnectQuiet() {
  if (!hasAdena()) return null
  try { return await getAccount() } catch { return null }
}

export default function AppShell({ route }) {
  const [network, setNetwork] = useState(getActiveNetwork)
  const [wallet, setWallet] = useState(null), [err, setErr] = useState(''), [net, setNet] = useState(null)
  const [mk, setMk] = useState({ status: 'loading', list: [], networkId: network.id })
  const [terms, setTerms] = useState(() => { try { return sessionStorage.getItem('cribb-terms') !== '1' } catch { return true } })
  const parts = route.split('/'), view = parts[2] || 'markets'
  // Always holds the CURRENT selected network, so async work that finishes after a switch can tell it is stale and drop its result.
  const netRef = useRef(network)
  netRef.current = network
  useEffect(() => subscribeNetwork(n => { setNetwork(n); setErr('') }), [])
  const choose = id => { if (id === network.id) return; setActiveNetwork(id); if (view === 'vault') go('#/app/markets') }

  const refreshWallet = useCallback(async (acct) => {
    const stale = () => netRef.current.id !== network.id
    try {
      const off = (() => { try { return localStorage.getItem(OFF_KEY) === '1' } catch { return false } })()
      if (off && !acct) { setNet(null); return setWallet(null) }   // user disconnected in-app: don't silently reconnect
      const a = acct || await adenaConnectQuiet()
      if (stale()) return
      if (!a) { setNet(null); return setWallet(null) }
      const v = await validateNetwork(a, network)
      if (stale()) return
      setNet(v)
      let balance = null
      if (v.ok) { try { balance = await nativeBalance(network, a.address) } catch { balance = null } }
      if (stale()) return
      setWallet({ ...a, balance })
    } catch { if (!stale()) setWallet(null) }
  }, [network])
  const connect = async () => {
    try { setErr(''); try { localStorage.removeItem(OFF_KEY) } catch {} await refreshWallet(await adenaConnect()) }
    catch (e) { setWallet(null); setErr(e instanceof WalletError ? e.message : `Wallet error: ${e.message}`) }
  }
  // Asks Adena to switch, then trusts only what GetAccount() reports afterwards (switchWalletTo throws if the chain did not change).
  const switchNet = async () => { try { setErr(''); await refreshWallet(await switchWalletTo(network)) } catch (e) { setErr(e.message); refreshWallet() } }
  // Adena has no programmatic "revoke site access", so disconnect is app-side: forget the account and don't auto-reconnect.
  const disconnect = () => { try { localStorage.setItem(OFF_KEY, '1') } catch {} setWallet(null); setNet(null); setErr('') }
  useEffect(() => { refreshWallet() }, [refreshWallet])
  useEffect(() => watchWallet(() => refreshWallet()), [refreshWallet])

  const loadMarkets = useCallback(async () => {
    const stale = () => netRef.current.id !== network.id
    const put = x => { if (!stale()) setMk({ ...x, list: x.list || [], networkId: network.id }) }
    // A different network's markets are never kept on screen: reset unless this is a refresh of the same network.
    setMk(prev => (prev.networkId === network.id ? prev : { status: 'loading', list: [], networkId: network.id }))
    if (network.problems.length) return put({ status: 'config', reason: network.problems.join(' ') })
    const v = await validateNetwork(null, network)
    if (!v.ok) return put({ status: 'error', reason: v.message })
    const rs = await realmStatus(network)
    if (!rs.deployed) {
      const pending = network.deployment.status === 'pending'
      return put({ status: 'unavailable', pending, reason: pending
        ? `The Cribb realm is not on ${network.name} yet (it was uploaded and is awaiting package approval). No markets are shown and no transactions are possible until it is live. (${rs.error})`
        : `The Cribb realm is not deployed at ${network.realm} on ${network.name} (${rs.error}).` })
    }
    try { put({ status: 'ok', list: (await fetchMarkets(network)).map(norm) }) }
    catch (e) { put({ status: e instanceof Unavailable ? 'unavailable' : 'error', reason: e.message }) }
  }, [network])
  useEffect(() => { loadMarkets() }, [loadMarkets])

  // What is rendered can only ever be the selected network's own data.
  const shown = mk.networkId === network.id ? mk : { status: 'loading', list: [] }
  const m = shown.list.find(x => String(x.id) === parts[3])
  return (
    <div className="min-h-svh bg-paper">
      {terms && <Terms onOk={() => { try { sessionStorage.setItem('cribb-terms', '1') } catch {} setTerms(false) }} />}
      <Header view={view} wallet={wallet} net={net} network={network} choose={choose} connect={connect} switchNet={switchNet} refresh={() => refreshWallet()} disconnect={disconnect} err={err} />
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-10">
        {view === 'create' ? <Create key={network.id} wallet={wallet} net={net} network={network} /> : view === 'vault' && m ? <Vault key={`${network.id}:${m.id}`} m={m} wallet={wallet} net={net} network={network} refreshWallet={() => refreshWallet()} refreshMarkets={loadMarkets} /> : <Markets key={`${network.id}:${parts[3] || ''}`} markets={shown.list} state={shown} network={network} initialQ={view === 'markets' && parts[3] ? decodeURIComponent(parts[3]) : ''} />}
      </main>
      <footer className="break-all px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] text-center font-mono text-[11px] text-slate md:text-xs">{network.name} · {network.chainId} · {network.realm}</footer>
    </div>)
}
