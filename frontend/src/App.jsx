import { useEffect, useState } from 'react'
import { fetchMetrics } from './lib.js'
import AppShell from './AppShell.jsx'
import Docs from './Docs.jsx'
import { Nav, Footer, CTA } from './site.jsx'

const ICONS = {
  GNOT: 'gnot.svg', wUGNOT: 'wugnot.svg', GNS: 'gns.svg', USDC: 'usdc.png',
  USDT: 'usdt.png', PERUN: 'perun.svg', GNOMIC: 'gnomic.svg', GNOMI: 'gnomi.svg',
}
const ROWS = [
  { items: ['GNOT','wUGNOT','GNS','USDC','USDT','PERUN','GNOMIC','GNOMI'], cls: '' },
  { items: ['PERUN','GNOMI','USDT','GNOT','GNOMIC','GNS','wUGNOT','USDC'], cls: 'rtl slow' },
  { items: ['USDC','GNOMIC','wUGNOT','PERUN','GNS','GNOMI','GNOT','USDT'], cls: '' },
]
function TokenIcon({ symbol }) {
  return <img src={`/tokens/${ICONS[symbol]}`} alt="" width="22" height="22" loading="lazy" draggable="false"
    className="h-[22px] w-[22px] shrink-0 object-contain" />
}

export function TokenPill({ symbol }) {
  // Opens the markets page pre-filtered to this token.
  return (
    <button type="button" onClick={() => { window.location.hash = `#/app/markets/${encodeURIComponent(symbol)}` }}
      className="mx-1.5 inline-flex items-center gap-2 rounded-full border border-obsidian/15 bg-white py-1.5 pl-1.5 pr-4 font-mono text-sm text-obsidian transition hover:border-obsidian">
      <TokenIcon symbol={symbol} />{symbol}
    </button>
  )
}

// Static 3D vault background (no animation). Decorative, behind the hero content.
function HeroBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <picture>
        <source media="(max-width: 1023px)" srcSet="/images/hero/hero-mobile.webp" />
        <img
          src="/images/hero/hero-1672.webp"
          srcSet="/images/hero/hero-1280.webp 1280w, /images/hero/hero-1672.webp 1672w"
          sizes="100vw"
          width="1672" height="941" alt="" fetchpriority="high" decoding="async" draggable="false"
          className="hero-img absolute select-none object-cover"
        />
      </picture>
      <div className="hero-veil absolute inset-0" />
    </div>
  )
}

function Hero() {
  return (
    <section className="relative overflow-hidden bg-white">
      <HeroBackground />
      <div className="hero-in relative z-10 mx-auto flex min-h-[100svh] max-w-7xl flex-col justify-center px-5 pb-12 pt-24 md:px-8">
        <h1 className="display max-w-5xl text-[clamp(3rem,min(9vw,16svh),8rem)]">Permissionless credit for every Gno asset</h1>
        <p className="mt-8 max-w-xl text-lg leading-relaxed text-slate">
          Isolated lending and borrowing for GNOT, stablecoins, and GRC20 tokens—in the Cribb app or composed directly inside your own Gno realm.
        </p>
        <div className="mt-8"><CTA className="px-8 py-4 text-base">Cribb It</CTA></div>
      </div>
    </section>
  )
}

function Marquee() {
  return (
    <section aria-label="Supported tokens" className="space-y-3 border-y border-obsidian/10 bg-paper py-6">
      {ROWS.map((r, i) => (
        <div key={i} className="marquee" aria-hidden={i > 0}>
          <div className={`track ${r.cls}`}>
            {[0, 1].map(k => (
              <div key={k} className="flex shrink-0">{Array(3).fill(r.items).flat().map((s, n) => <TokenPill key={s + n} symbol={s} />)}</div>
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}

const fmt = n => n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: n > 0 && n < 1 ? 4 : 2 })

function Metrics() {
  const [m, setM] = useState(null)
  useEffect(() => {
    let live = true
    const load = () => fetchMetrics().then(r => live && setM(r)).catch(() => {})
    load(); const t = setInterval(load, 30000)
    return () => { live = false; clearInterval(t) }
  }, [])
const items = [
  ['Total deposits', m?.deposits, 'GNOT'],
  ['Available to borrow', m?.available, 'GNOT'],
  ['Active markets', m?.markets, ''],
]
  return (
    <section className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-24">
      <dl className="grid divide-y divide-obsidian/15 border-y border-obsidian/15 md:grid-cols-3 md:divide-x md:divide-y-0">
        {items.map(([label, v], i) => (
          <div key={label} className={`py-8 md:py-10 ${i ? 'md:pl-8' : ''}`}>
            <dt className="text-sm text-slate">{label}</dt>
            <dd className="display mt-2 text-6xl tabular-nums md:text-7xl" style={{ fontVariantNumeric: 'tabular-nums' }}>{v == null
  ? <span className="font-mono text-4xl font-normal text-slate/50">—</span>
  : <>{fmt(v)}{items[i][2] && <span className="ml-2 font-mono text-sm font-normal normal-case tracking-normal text-slate">{items[i][2]}</span>}</>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

const FEATURES = [
  { tag: 'Isolation', shape: 'circle', title: 'Zero contagion, vault by vault',
    body: 'Every GRC20 collateral asset lives in its own compartmentalized vault. Volatility in one market never puts other pools at risk.', href: '#/app/markets' },
  { tag: 'Markets', shape: 'diamond', title: 'Launch a lending market in one transaction',
    body: 'Any builder, DAO, or token creator on Gno.land can spin up a dedicated borrowing market, with its own LTVs, interest curve, and oracle feed.', href: '#/app/create' },
  { tag: 'Builders', shape: 'layers', title: 'Composable by design, native to Gno',
    body: 'Built in pure Gno (/p/ + /r/), so any realm can import Cribb’s lending math or query live market solvency on-chain.', href: '#/docs' },
]

// Placeholder visuals (swap for real artwork later via the data-slot wrapper).
function Shape({ type }) {
  const glass = 'absolute border border-white/60 bg-white/30 backdrop-blur-[2px]'
  if (type === 'circle') return (<>
    <div className={`${glass} left-1/2 top-1/2 h-[64%] w-[64%] -translate-x-1/2 -translate-y-1/2 rounded-full`} />
    <div className={`${glass} left-1/2 top-[19%] h-[18%] w-[18%] -translate-x-1/2 rounded-full`} />
  </>)
  if (type === 'diamond') return (
    <div className={`${glass} left-1/2 top-1/2 h-[34%] w-[34%] -translate-x-1/2 -translate-y-1/2`}>
      <div className="absolute inset-[14%] rotate-45 border border-white/70 bg-white/30" />
    </div>)
  return (
    <svg viewBox="0 0 100 100" className="absolute left-1/2 top-1/2 w-[46%] -translate-x-1/2 -translate-y-1/2" fill="rgba(255,255,255,.35)" stroke="rgba(255,255,255,.8)" strokeWidth=".8">
      {[18, 38, 58].map(y => <polygon key={y} points={`50,${y} 90,${y + 15} 50,${y + 30} 10,${y + 15}`} />)}
    </svg>)
}

function VisualPanel({ type, n }) {
  const cross = 'absolute text-lg leading-none text-white/80'
  return (
    <div data-slot={`feature-${n}-visual`} className="relative aspect-[4/3] overflow-hidden rounded-3xl md:aspect-square"
      style={{ background: 'radial-gradient(circle at 50% 35%, #D3F871 0%, #B8F328 55%, #9EDD14 100%)' }}>
      <div className="absolute inset-[12%]" style={{
        backgroundImage: 'linear-gradient(rgba(255,255,255,.35) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.35) 1px,transparent 1px)',
        backgroundSize: '5.5% 5.5%' }}>
        <span className={`${cross} -left-2 -top-2`}>+</span><span className={`${cross} -right-2 -top-2`}>+</span>
        <span className={`${cross} -bottom-2 -left-2`}>+</span><span className={`${cross} -bottom-2 -right-2`}>+</span>
      </div>
      <Shape type={type} />
    </div>)
}

function Features() {
  return (
    <section className="bg-paper">
      <div className="mx-auto max-w-7xl px-5 py-20 md:px-8 md:py-28">
        <h2 className="display max-w-4xl text-[clamp(2.75rem,7vw,5.5rem)]">Isolated credit vaults tailored to every token</h2>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate">
          Deploy liquidity on-chain through Cribb’s isolated money-market infrastructure. Permissionlessly spin up dedicated lending chambers with custom LTVs, kinked interest curves, and oracle feeds—with zero cross-pool contagion.
        </p>
        <div className="mt-16 space-y-20 md:mt-24 md:space-y-28">
          {FEATURES.map((f, i) => (
            <article key={f.tag} className="grid items-center gap-8 md:grid-cols-2 md:gap-16">
              <div className={i % 2 ? 'md:order-2' : ''}><VisualPanel type={f.shape} n={i + 1} /></div>
              <div className={i % 2 ? 'md:order-1' : ''}>
                <span className="inline-block rounded-full border border-obsidian/20 px-3 py-1 font-mono text-xs uppercase tracking-wider text-slate">{f.tag}</span>
                <h3 className="display mt-5 text-4xl md:text-6xl">{f.title}</h3>
                <p className="mt-5 max-w-md text-lg leading-relaxed text-slate">{f.body}</p>
                <a href={f.href} className="mt-8 inline-flex items-center gap-3 rounded-full bg-white py-2 pl-6 pr-2 font-medium shadow-sm ring-1 ring-obsidian/10 transition hover:ring-obsidian/30">
                  Discover
                  <span className="grid h-9 w-9 place-content-center rounded-full bg-obsidian text-lime" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                  </span>
                </a>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

function Landing() {
  return (<><Nav active="home" /><main><Hero /><Marquee /><Metrics /><Features /></main><Footer /></>)
}

export default function App() {
  const [h, setH] = useState(window.location.hash)
  useEffect(() => {
    const f = () => { setH(window.location.hash); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f)
  }, [])
  return h.startsWith('#/app') ? <AppShell route={h} /> : h.startsWith('#/docs') ? <Docs route={h} /> : <Landing />
}
