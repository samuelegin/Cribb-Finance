import { useCallback, useEffect, useState } from 'react'
import { REALM, CHAIN_ID, REALM_ADDR, EXPLORER, configProblems } from './lib/config.js'
import { WalletError, getAccount, connect as adenaConnect, validateNetwork, switchToConfiguredNetwork, onWalletChange, hasAdena } from './lib/adena.js'
import { GAPS, MAX_U64, validTokenKey } from './lib/abi.js'
import { Unavailable, realmStatus, fetchMarkets, fetchPosition, fetchRealmAddress, previewShares, nativeBalance, writeTx, approveCollateral, capabilities } from './lib/cribb.js'
import { parseUnits, formatUnits } from './lib/units.js'

const pct = n => n == null ? '—' : `${(n * 100).toFixed(1)}%`
const f2 = n => Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'
const go = h => { window.location.hash = h }
// Stage B realm: MarketJSON supplies the full RiskConfig, so rate/LTV are real. Against a Stage A realm (Render only)
// those fields stay undefined and render as "—" (hasCfg).
const rate = (m, u) => u <= m.kink ? m.base + m.sl * (u / m.kink) : m.base + m.sl + m.sh * ((u - m.kink) / (1 - m.kink))
const norm = m => ({ ...m, supplied: Number(m.totalSupplyAssets) / 1e6, borrowed: Number(m.totalBorrowAssets) / 1e6 })
const hasCfg = m => m.kink != null && m.base != null
const stats = m => { const u = m.supplied ? Math.min(1, m.borrowed / m.supplied) : (m.borrowed > 0 ? 1 : 0), b = hasCfg(m) ? rate(m, u) : null
  return { u, b, s: b == null ? null : b * u, avail: Math.max(0, m.supplied - m.borrowed) } }
const oracleLabel = m => m.tripped ? 'Tripped' : !m.hasPrice ? 'No price yet' : m.paused ? 'Paused' : 'Price set'

const ICONS = { GNOT: 'gnot.svg', wUGNOT: 'wugnot.svg', GNS: 'gns.svg', USDC: 'usdc.png', USDT: 'usdt.png', PERUN: 'perun.svg', GNOMIC: 'gnomic.svg', GNOMI: 'gnomi.svg' }
function TokenIcon({ s, size = 32 }) {
  const [bad, setBad] = useState(!ICONS[s])
  return bad
    ? <span style={{ width: size, height: size }} className="grid shrink-0 place-content-center rounded-full bg-obsidian font-mono text-xs font-bold text-lime">{s[0]}</span>
    : <img src={`/tokens/${ICONS[s]}`} alt="" width={size} height={size} onError={() => setBad(true)} className="shrink-0 rounded-full object-contain" style={{ width: size, height: size }} />
}
const Pair = ({ a, b, size = 40 }) => <span className="flex shrink-0 -space-x-3"><TokenIcon s={a} size={size} /><span className="rounded-full ring-2 ring-paper"><TokenIcon s={b} size={size} /></span></span>

const Card = ({ children, className = '' }) => <div className={`rounded-2xl border border-obsidian/10 bg-white p-5 ${className}`}>{children}</div>
const Stat = ({ label, value, unit }) => (
  <Card><div className="text-sm text-slate">{label}</div>
    <div className="display mt-1 text-5xl" style={{ fontVariantNumeric: 'tabular-nums' }}>{value}{unit && <span className="ml-2 font-mono text-sm font-normal normal-case tracking-normal text-slate">{unit}</span>}</div></Card>
)
const Btn = ({ children, ...p }) => <button {...p} className={`rounded-full bg-lime px-6 py-3 font-semibold text-obsidian transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 ${p.className || ''}`}>{children}</button>

function Terms({ onOk }) {
  const [ok, setOk] = useState(false)
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-obsidian/60 p-4">
      <div role="dialog" aria-modal="true" className="max-h-[90svh] w-full max-w-lg overflow-auto rounded-3xl bg-white p-8">
        <div className="-mx-8 -mt-8 mb-6 h-3 rounded-t-3xl bg-lime" />
        <h2 className="display text-4xl">Before you continue</h2>
        <p className="mt-4 text-slate">Cribb is a non-custodial interface to experimental smart contracts on Gno.land’s Onyx testnet. It does not hold your assets or give financial advice. Contracts can fail, oracles can misreport, and you can lose everything you supply or deposit.</p>
        <p className="mt-3 text-slate">Your wallet may ask you to approve contracts. Check every approval before you sign, because on-chain transactions cannot be reversed.</p>
        <label className="mt-6 flex gap-3 rounded-xl bg-paper p-4 text-sm">
          <input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} className="mt-1 h-4 w-4 accent-[#11151C]" />
          <span>I understand the risks, I’m not subject to sanctions, and I’m responsible for using Cribb lawfully where I am.</span>
        </label>
        <Btn disabled={!ok} onClick={onOk} className="mt-6 w-full">Continue</Btn>
      </div>
    </div>)
}


function TxStatus({ tx }) {
  if (!tx) return null
  const link = h => EXPLORER ? <a href={`${EXPLORER.replace(/\/$/, '')}/tx/${encodeURIComponent(h)}`} target="_blank" rel="noreferrer" className="underline">view</a> : null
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

function Header({ view, wallet, net, connect, switchNet, err }) {
  const tabs = [['markets', 'Markets'], ['create', 'Create a Cribb']]
  const bad = wallet && net && !net.ok
  return (
    <header className="sticky top-0 z-40 border-b border-obsidian/10 bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-5 md:px-8">
        <a href="#/" className="display text-2xl">Cribb</a>
        <nav className="ml-2 flex gap-1">{tabs.map(([k, l]) => (
          <a key={k} href={`#/app/${k}`} className={`rounded-full px-3 py-1.5 text-sm font-medium ${view === k || (k === 'markets' && view === 'vault') ? 'bg-obsidian text-white' : 'text-slate hover:text-obsidian'}`}>{l}</a>))}</nav>
        <span className="hidden rounded-full border border-obsidian/15 px-3 py-1 font-mono text-xs text-slate sm:inline">{CHAIN_ID || 'network not configured'} testnet</span>
        <div className="ml-auto text-right">
          {wallet ? <span className="rounded-full bg-paper px-4 py-2 font-mono text-sm">{wallet.address.slice(0, 6)}…{wallet.address.slice(-4)} · {wallet.balance == null ? '—' : formatUnits(wallet.balance, 6, 4)} GNOT</span>
            : <Btn onClick={connect} className="!py-2 text-sm">Connect Adena</Btn>}
        </div>
      </div>
      {(err || bad) && <div role="alert" className="bg-amber-50 px-5 py-2 text-center text-sm text-amber-900">{bad ? net.message : err}{bad && net.reason === 'wallet' && <button onClick={switchNet} className="ml-3 underline">Switch network</button>}</div>}
    </header>)
}

function Markets({ markets, state }) {
  const [q, setQ] = useState('')
  const rows = markets.filter(m => m.sym.toLowerCase().includes(q.trim().toLowerCase()))
  const sum = k => markets.reduce((a, m) => a + m[k], 0)
  const none = markets.length === 0
  const ok = state.status === 'ok'
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="display text-5xl md:text-6xl">Isolated markets</h1>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Stat label="Total supplied" value={!ok || none ? '—' : f2(sum('supplied'))} unit="GNOT" />
        <Stat label="Total borrowed" value={!ok || none ? '—' : f2(sum('borrowed'))} unit="GNOT" />
        <Stat label="Isolated chambers" value={ok ? markets.length : '—'} />
      </div>
      {none ? (
        <Card className="py-14 text-center"><div className="display text-3xl">{state.status === 'loading' ? 'Loading markets…' : ok ? 'No markets on-chain yet' : 'Markets unavailable'}</div>
          <p className="mx-auto mt-2 max-w-md text-slate">{state.status === 'loading' ? 'Reading the Onyx realm.' : ok ? 'Once a market is created it will appear here.' : state.reason}</p>
          {ok && <div className="mt-6 flex justify-center gap-3"><Btn onClick={() => go('#/app/create')}>Create a Cribb</Btn></div>}</Card>
      ) : (
        <Card className="!p-0">
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <span className="font-mono text-sm text-slate">{rows.length} market{rows.length === 1 ? '' : 's'}</span>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Filter markets" aria-label="Filter markets" className="w-full max-w-xs rounded-full border border-obsidian/15 bg-paper px-4 py-2 text-sm outline-none focus:border-obsidian" />
          </div>
          <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
            <thead className="text-slate"><tr>{['Collateral / Loan', 'LTV / Liq.', 'Supply APR', 'Borrow APR', 'Available', 'Oracle', ''].map(h => <th key={h} className="px-5 py-5 font-medium">{h}</th>)}</tr></thead>
            <tbody className="font-mono">{rows.map(m => { const s = stats(m); return (
              <tr key={m.id} onClick={() => go(`#/app/vault/${m.id}`)} className="cursor-pointer border-t border-obsidian/10 hover:bg-paper">
                <td className="px-5 py-5 font-sans font-semibold"><span className="flex items-center gap-3"><Pair a={m.sym} b="GNOT" size={32} />{m.sym} / GNOT</span></td><td className="px-5 py-5">{pct(m.ltv)} / {pct(m.liq)}</td>
                <td className="px-5 py-5">{pct(s.s)}</td><td className="px-5 py-5">{pct(s.b)}</td><td className="px-5 py-5">{f2(s.avail)}</td>
                <td className="px-5 py-5 font-sans"><span className="rounded-full bg-lime/30 px-2.5 py-1 text-xs">{oracleLabel(m)}</span></td>
                <td className="px-5 py-5 font-sans font-semibold">Open Vault →</td></tr>) })}</tbody>
          </table></div>{rows.length === 0 && <p className="px-5 pb-6 text-center text-slate">No markets match “{q}”.</p>}</Card>)}
    </div>)
}

function Curve({ m }) {
  const { u } = stats(m), W = 320, H = 150, max = rate(m, 1)
  const pts = Array.from({ length: 51 }, (_, i) => `${(i / 50) * W},${H - (rate(m, i / 50) / max) * (H - 10) - 5}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Interest rate curve">
      <polyline points={pts} fill="none" stroke="#11151C" strokeWidth="2" />
      <line x1={m.kink * W} x2={m.kink * W} y1="0" y2={H} stroke="#4A515D" strokeDasharray="4 4" />
      <circle cx={u * W} cy={H - (rate(m, u) / max) * (H - 10) - 5} r="5" fill="#B8F328" stroke="#11151C" strokeWidth="2" />
      <text x={m.kink * W - 4} y="12" textAnchor="end" fontSize="10" fill="#4A515D" fontFamily="JetBrains Mono">kink {pct(m.kink)}</text>
    </svg>)
}

function Vault({ m, wallet, net, refreshWallet, refreshMarkets }) {
  const [pos, setPos] = useState({ status: 'idle' })       // on-chain position via PositionJSON
  const [tab, setTab] = useState('Supply'), [out, setOut] = useState(false), [amt, setAmt] = useState(''), [borrower, setBorrower] = useState('')
  const [ack, setAck] = useState(false), [tx, setTx] = useState(null)
  const caps = capabilities(), ready = !!wallet && net?.ok
  const busy = tx && (tx.phase === 'signing' || tx.phase === 'pending')
  useEffect(() => {
    if (!wallet) return setPos({ status: 'idle' })
    let live = true
    setPos({ status: 'loading' })
    fetchPosition(m.id, wallet.address).then(v => live && setPos({ status: 'ok', v })).catch(e => live && setPos({ status: 'unavailable', reason: e.message }))
    return () => { live = false }
  }, [m.id, wallet, m.totalBorrowAssets, m.totalSupplyAssets])

  const s = stats(m)
  // Collateral decimals come from the market config (Stage B). Without it (Stage A realm) amounts are base units.
  const dec = tab === 'Collateral' ? (m.dec ?? 0) : 6
  const units = parseUnits(amt, dec)
  const tone = h => h < 1.05 ? '#DC2626' : h < 1.5 ? '#F59E0B' : '#B8F328'
  const writeKey = tab === 'Supply' ? (out ? 'withdraw' : 'supply') : tab === 'Collateral' ? (out ? 'withdrawCollateral' : 'depositCollateral') : tab === 'Borrow' ? 'borrow' : tab === 'Repay' ? 'repay' : 'liquidate'
  // Supply/withdraw/borrow guards come from the realm's Preview* views (0.5% tolerance). Liquidation has no preview view,
  // so it is sent with minCollateralOut 0 only after the user acknowledges it (GAPS.liquidationGuard).
  const needsAck = writeKey === 'liquidate'
  const bad = !ready ? (wallet ? 'Wrong network' : 'Connect Adena first') : !caps[writeKey] ? 'Realm function unavailable'
    : m.paused && ['supply', 'withdraw', 'borrow', 'depositCollateral', 'withdrawCollateral'].includes(writeKey) && writeKey !== 'withdraw' ? 'Market is paused'
    : m.badDebt > 0n && ['supply', 'borrow', 'depositCollateral'].includes(writeKey) ? 'Market carries bad debt'
    : !(units && units > 0n) ? 'Enter an amount'
    : tab === 'Liquidate' && !/^g1[0-9a-z]{30,}$/.test(borrower.trim()) ? 'Enter the borrower address'
    : ['supply', 'repay', 'liquidate'].includes(writeKey) && wallet.balance != null && units > wallet.balance ? 'Insufficient GNOT balance'
    : writeKey === 'withdraw' && units > BigInt(m.totalSupplyAssets) ? 'Exceeds market supply'
    : writeKey === 'borrow' && units > BigInt(m.totalSupplyAssets > m.totalBorrowAssets ? m.totalSupplyAssets - m.totalBorrowAssets : 0n) ? 'Exceeds available liquidity'
    : needsAck && !ack ? 'Acknowledge the slippage notice' : null

  async function run() {
    setTx(null)
console.log('[Cribb submit]', { tab, out, writeKey, amount: String(units), marketId: m.id })
    const amount = units ?? 0n
    const p = { marketId: m.id, amount, borrower: borrower.trim(), minShares: 0n, maxShares: MAX_U64, maxDebtShares: MAX_U64, minCollateralOut: 0n }
    try {
      if (writeKey === 'supply') p.minShares = (await previewShares('supply', m.id, amount)) * 9950n / 10000n
      if (writeKey === 'withdraw') { const x = await previewShares('withdraw', m.id, amount); p.maxShares = (x * 10050n + 9999n) / 10000n }
      if (writeKey === 'borrow') { const x = await previewShares('borrow', m.id, amount); p.maxDebtShares = (x * 10050n + 9999n) / 10000n }
    } catch (e) {
      if (m.dec != null) return setTx({ phase: 'failed', message: `Could not compute the slippage guard: ${e.message}` })   // Stage B realm: never fall back to "no guard" silently
    }
    const steps = []
    if (tab === 'Collateral' && !out) {
      let spender = ''
      try { spender = await fetchRealmAddress() } catch { spender = REALM_ADDR }
      if (!spender) return setTx({ phase: 'failed', message: 'Cannot determine the Cribb realm address (RealmAddress view failed and VITE_REALM_ADDR is not set); cannot approve the GRC20 transfer.' })
      steps.push(['Approve collateral', cb => approveCollateral(m.path, spender, amount, cb)])
    }
    steps.push([tab, cb => writeTx(writeKey, p, cb)])
    if (await runTx(steps, setTx)) { setAmt(''); await Promise.all([refreshWallet(), refreshMarkets()]) }
  }
  const inp = 'w-full rounded-xl border border-obsidian/15 bg-white px-4 py-3 font-mono text-lg outline-none focus:border-obsidian'
  const dash = '—'
  const chips = [...(hasCfg(m) ? [`Max LTV ${pct(m.ltv)}`, `Liq. threshold ${pct(m.liq)}`, `Liq. bonus ${pct(m.bonus)}`, `Kink ${pct(m.kink)}`] : ['Risk parameters not exposed by realm']), m.price != null ? `Price ${m.price} (oracle ${m.oracleUsable === false ? 'unusable' : m.oracleUsable ? 'fresh' : 'unchecked'})` : 'No oracle price yet',
    m.paused && 'PAUSED', m.badDebt > 0n && `Bad debt ${formatUnits(m.badDebt, 6)} GNOT`, `Collateral ${m.path}`].filter(Boolean)
  return (
    <div className="space-y-6">
      <a href="#/app/markets" className="text-sm text-slate hover:text-obsidian">← Markets</a>
      <div><div className="flex items-center gap-4"><Pair a={m.sym} b="GNOT" /><h1 className="display text-5xl md:text-6xl">{m.sym} / GNOT isolated chamber #{m.id}</h1></div>
        <div className="mt-3 flex flex-wrap gap-2 font-mono text-xs">{chips.map(t => <span key={t} className="rounded-full border border-obsidian/15 px-3 py-1">{t}</span>)}</div></div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card><h2 className="display text-3xl">Market</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-4 font-mono">
              {[['Supplied', formatUnits(m.totalSupplyAssets, 6), 'GNOT'], ['Borrowed', formatUnits(m.totalBorrowAssets, 6), 'GNOT'], ['Available', f2(s.avail), 'GNOT'], ['Reserves', formatUnits(m.reserves, 6), 'GNOT']].map(([l, v, u]) => <div key={l}><div className="font-sans text-sm text-slate">{l}</div><div className="text-xl">{v} <span className="text-sm text-slate">{u}</span></div></div>)}</div></Card>
          <Card><h2 className="display text-3xl">Your position</h2>
            {(() => {
              const v = pos.status === 'ok' ? pos.v : null
              const hf = v && v.healthFactorWad != null ? Number(v.healthFactorWad) / 1e18 : null
              const cdec = m.dec ?? 0
              const cells = [['Supplied', v ? formatUnits(v.supplyAssets, 6) : dash, 'GNOT'], ['Collateral', v ? formatUnits(v.collateral, cdec) : dash, m.sym], ['Debt', v && v.debtAssets != null ? formatUnits(v.debtAssets, 6) : dash, 'GNOT']]
              return <>
                <div className="mt-4 grid gap-4 sm:grid-cols-3 font-mono">{cells.map(([l, x, u]) => <div key={l}><div className="font-sans text-sm text-slate">{l}</div><div className="text-2xl">{x} <span className="text-sm text-slate">{u}</span></div></div>)}</div>
                <div className="mt-6"><div className="flex justify-between text-sm"><span className="text-slate">Health factor</span><span className="font-mono">{v && v.debtAssets === 0n ? 'no debt' : hf == null ? dash : hf.toFixed(2)}</span></div>
                  <div className="mt-2 h-3 overflow-hidden rounded-full bg-obsidian/10"><div className="h-full rounded-full" style={{ width: `${hf == null ? 0 : Math.min(100, (hf / 2) * 100)}%`, background: tone(hf ?? 2) }} /></div>
                  <div className="mt-1 text-xs text-slate">collateral value × liq. threshold ÷ debt · below 1.00 is liquidatable{v && v.liquidatable ? ' · THIS POSITION IS LIQUIDATABLE' : ''}</div></div>
                {pos.status === 'idle' && <p className="mt-4 text-sm text-slate">Connect your wallet to see your position.</p>}
                {pos.status === 'unavailable' && <p className="mt-4 text-sm text-slate">Position unavailable: {pos.reason}</p>}
                {v && !v.priceUsable && <p className="mt-4 text-sm text-slate">No usable oracle price right now, so health factor and borrowing power are not shown.</p>}</>
            })()}</Card>
          <Card><h2 className="display text-3xl">Interest rate curve</h2>
            {hasCfg(m) ? <><div className="mt-3"><Curve m={m} /></div><div className="font-mono text-sm text-slate">Utilization {pct(s.u)} · Borrow {pct(s.b)} · Supply {pct(s.s)}</div></>
              : <><div className="mt-3 font-mono text-sm text-slate">Utilization {pct(s.u)} (from supplied/borrowed totals)</div><p className="mt-2 text-sm text-slate">Rate curve unavailable: this realm does not export the market configuration (Stage A realm).</p></>}</Card>
        </div>
        <Card className="h-fit">
          <div className="flex gap-1 rounded-full bg-paper p-1 text-sm">{['Supply', 'Collateral', 'Borrow', 'Repay', 'Liquidate'].map(t => <button key={t} onClick={() => { setTab(t); setOut(false); setAmt(''); setTx(null) }} className={`flex-1 rounded-full py-2 font-medium ${tab === t ? 'bg-obsidian text-white' : 'text-slate'}`}>{t}</button>)}</div>
          {(tab === 'Supply' || tab === 'Collateral') && <div className="mt-4 flex gap-4 text-sm">{[false, true].map(o => <button key={String(o)} onClick={() => setOut(o)} className={out === o ? 'font-semibold underline' : 'text-slate'}>{tab === 'Supply' ? (o ? 'Withdraw' : 'Supply') : (o ? 'Withdraw' : 'Deposit')}</button>)}</div>}
          {tab === 'Liquidate' && <label className="mt-4 block text-sm text-slate">Borrower address
            <input value={borrower} onChange={e => setBorrower(e.target.value)} placeholder="g1…" className={`${inp} mt-1 !text-sm`} /></label>}
          <label className="mt-4 block text-sm text-slate">Amount ({tab === 'Collateral' ? (m.dec != null ? m.sym : `${m.sym}, base units`) : 'GNOT'})
            <input value={amt} onChange={e => setAmt(e.target.value)} inputMode="decimal" placeholder={tab === 'Collateral' ? '0' : '0.0'} className={`${inp} mt-1`} /></label>
          {amt && !units && <p className="mt-1 text-xs text-red-700">Enter a valid amount{dec ? ` with at most ${dec} decimals` : ' (whole number)'}.</p>}
          <div className="mt-2 font-mono text-xs text-slate">{['supply', 'repay', 'liquidate'].includes(writeKey) ? `Wallet: ${wallet?.balance == null ? dash : formatUnits(wallet.balance, 6)} GNOT` : ''}</div>
          {tab === 'Repay' && <p className="mt-3 text-xs text-slate">Attach what you want to repay; the realm applies up to your debt and refunds any excess. </p>}
          {tab === 'Repay' && pos.status === 'ok' && pos.v.debtAssets != null && pos.v.debtAssets > 0n && <button type="button" onClick={() => setAmt(formatUnits(pos.v.debtAssets + pos.v.debtAssets / 1000n + 1000n, 6, 6))} className="mt-2 text-xs underline">Fill full debt (+0.1% buffer for interest; the excess is refunded)</button>}
          {tab === 'Liquidate' && <p className="mt-3 text-xs text-slate">Permissionless: the realm repays up to the attached GNOT only if the borrower is liquidatable (50% close factor), and sends you their collateral plus bonus. Requires a direct wallet call.</p>}
          {needsAck && <label className="mt-4 flex gap-2 rounded-lg bg-paper p-3 text-xs"><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} className="mt-0.5 accent-[#11151C]" /><span>{GAPS.liquidationGuard} I accept that this transaction is sent without a collateral guard.</span></label>}
          <Btn onClick={run} disabled={busy || !!bad} className="mt-5 w-full">{busy ? (tx.phase === 'signing' ? 'Confirm in Adena…' : 'Waiting for confirmation…') : bad || (tab === 'Supply' ? (out ? 'Withdraw GNOT' : 'Supply GNOT') : tab === 'Collateral' ? (out ? 'Withdraw collateral' : 'Deposit collateral') : tab === 'Borrow' ? 'Borrow GNOT' : tab === 'Repay' ? 'Repay' : 'Liquidate')}</Btn>
          <TxStatus tx={tx} />
        </Card>
      </div>
    </div>)
}

function Create({ wallet, net }) {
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
    await runTx([['Create market', cb => writeTx('createMarket', { path: f.path.trim(), dec: n('dec'), ltvBps: bps('ltv'), liqBps: bps('liq'), bonusBps: bps('bonus'), baseBps: bps('base'), slopeLowBps: bps('sl'), slopeHighBps: bps('sh'), kinkBps: bps('kink'), quorum: Number(f.q), reserveFactorBps: bps('rf'), maxPriceAgeBlocks: Number(f.age), maxPriceJumpBps: bps('jump'), minDebtUgnot: parseUnits(String(f.mind), 6) }, cb)]], setTx)
  }
  const Field = ({ k, label, suffix }) => <label className="block text-sm text-slate">{label}<div className="relative mt-1"><input value={f[k]} onChange={set(k)} inputMode="decimal" className="w-full rounded-xl border border-obsidian/15 px-4 py-3 font-mono text-obsidian outline-none focus:border-obsidian" />{suffix && <span className="absolute right-4 top-3.5 font-mono text-sm">{suffix}</span>}</div></label>
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="display text-5xl md:text-6xl">Create a Cribb</h1>
      <p className="text-slate">Launch a permissionless isolated market for any GRC20 collateral, borrowed against GNOT.</p>
      <Card className="space-y-4">
        <Field k="path" label="GRC20 registry key (realm path.SYMBOL)" />
        <Field k="dec" label="Collateral decimals (must match the token)" />
        <div className="grid gap-4 sm:grid-cols-3"><Field k="ltv" label="Max LTV" suffix="%" /><Field k="liq" label="Liq. threshold" suffix="%" /><Field k="bonus" label="Liq. bonus" suffix="%" /></div>
        <div className="grid gap-4 sm:grid-cols-4"><Field k="base" label="Base APR" suffix="%" /><Field k="sl" label="Slope low" suffix="%" /><Field k="sh" label="Slope high" suffix="%" /><Field k="kink" label="Kink" suffix="%" /></div>
        <Field k="q" label="Min oracle quorum (1–32)" />
        <div className="grid gap-4 sm:grid-cols-4"><Field k="rf" label="Reserve factor" suffix="%" /><Field k="age" label="Max price age" suffix="blocks" /><Field k="jump" label="Max price jump" suffix="%" /><Field k="mind" label="Min debt" suffix="GNOT" /></div>
      </Card>
      <div className={`rounded-xl px-4 py-3 text-sm ${errs.length ? 'bg-red-50 text-red-800' : 'bg-lime/20'}`}>
        {errs.length ? errs.map(e => <div key={e}>• {e}</div>) : <>Solvency check passed: {n('liq')}% × (1 + {n('bonus')}%) = {(n('liq') * (1 + n('bonus') / 100)).toFixed(1)}% ≤ 100%</>}</div>
      <Btn onClick={submit} disabled={!!errs.length || !ready || busy || !caps.createMarket} className="w-full">{!wallet ? 'Connect Adena to deploy' : !ready ? 'Wrong network' : !caps.createMarket ? 'Realm function unavailable' : busy ? 'Waiting for confirmation…' : 'Deploy isolated Cribb'}</Btn>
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
  const [wallet, setWallet] = useState(null), [err, setErr] = useState(''), [net, setNet] = useState(null)
  const [mk, setMk] = useState({ status: 'loading', list: [] })
  const [terms, setTerms] = useState(() => { try { return sessionStorage.getItem('cribb-terms') !== '1' } catch { return true } })
  const parts = route.split('/'), view = parts[2] || 'markets'

  const refreshWallet = useCallback(async (acct) => {
    try {
      const a = acct || await adenaConnectQuiet()
      if (!a) return setWallet(null)
      const v = await validateNetwork(a); setNet(v)
      let balance = null
      if (v.ok) { try { balance = await nativeBalance(a.address) } catch { balance = null } }
      setWallet({ ...a, balance })
    } catch { setWallet(null) }
  }, [])
  const connect = async () => {
    try { setErr(''); await refreshWallet(await adenaConnect()) }
    catch (e) { setWallet(null); setErr(e instanceof WalletError ? e.message : `Wallet error: ${e.message}`) }
  }
  const switchNet = async () => { try { await refreshWallet(await switchToConfiguredNetwork()) } catch (e) { setErr(e.message) } }
  useEffect(() => { refreshWallet() }, [refreshWallet])
  useEffect(() => onWalletChange(() => refreshWallet()), [refreshWallet])

  const loadMarkets = useCallback(async () => {
    const cp = configProblems()
    if (cp.length) return setMk({ status: 'config', list: [], reason: cp.join(' ') })
    const v = await validateNetwork(null)
    if (!v.ok) return setMk({ status: 'error', list: [], reason: v.message })
    const rs = await realmStatus()
    if (!rs.deployed) return setMk({ status: 'unavailable', list: [], reason: `The Cribb realm is not deployed at ${REALM} on this network (${rs.error}).` })
    try { setMk({ status: 'ok', list: (await fetchMarkets()).map(norm) }) }
    catch (e) { setMk({ status: e instanceof Unavailable ? 'unavailable' : 'error', list: [], reason: e.message }) }
  }, [])
  useEffect(() => { loadMarkets() }, [loadMarkets])

  const m = mk.list.find(x => String(x.id) === parts[3])
  return (
    <div className="min-h-svh bg-paper">
      {terms && <Terms onOk={() => { try { sessionStorage.setItem('cribb-terms', '1') } catch {} setTerms(false) }} />}
      <Header view={view} wallet={wallet} net={net} connect={connect} switchNet={switchNet} err={err} />
      <main className="mx-auto max-w-7xl px-5 py-10 md:px-8">
        {view === 'create' ? <Create wallet={wallet} net={net} /> : view === 'vault' && m ? <Vault key={m.id} m={m} wallet={wallet} net={net} refreshWallet={() => refreshWallet()} refreshMarkets={loadMarkets} /> : <Markets markets={mk.list} state={mk} />}
      </main>
      <footer className="px-5 pb-8 text-center font-mono text-xs text-slate">{REALM}</footer>
    </div>)
}
