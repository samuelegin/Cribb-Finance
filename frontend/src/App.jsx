import { useEffect, useState } from 'react'
import { fetchMetrics } from './lib.js'
import AppShell from './AppShell.jsx'

const ICONS = {
  GNOT: 'gnot.svg', wUGNOT: 'wugnot.svg', GNS: 'gns.svg', USDC: 'usdc.png',
  USDT: 'usdt.png', PERUN: 'perun.svg', GNOMIC: 'gnomic.svg', GNOMI: 'gnomi.svg',
}
const ROWS = [
  { items: ['GNOT','wUGNOT','GNS','USDC','USDT','PERUN','GNOMIC','GNOMI'], cls: '' },
  { items: ['PERUN','GNOMI','USDT','GNOT','GNOMIC','GNS','wUGNOT','USDC'], cls: 'rtl slow' },
  { items: ['USDC','GNOMIC','wUGNOT','PERUN','GNS','GNOMI','GNOT','USDT'], cls: '' },
]
const NAV = [['Markets', '#/app/markets'], ['Create a Cribb', '#/app/create'], ['Docs', '#'], ['Onyx Testnet', '#']]
const env = import.meta.env

function Logo({ size = 26 }) {
  // Official Cribb icon, cropped to its artwork bounds
  return (
    <svg width={size} height={size * 0.9} viewBox="20 40 216 196" fill="none" aria-hidden="true">
      <path d="M24 105 L128 45 L232 105 L232 205 L188 230 L188 130 L128 95 L68 130 L68 230 L24 205 Z" fill="#17191C" />
      <path d="M84 145 L128 120 L172 145 L172 230 L148 230 L148 159 L128 147 L108 159 L108 230 L84 230 Z" fill="#555B62" />
      <path d="M116 178 L128 171 L140 178 L140 230 L116 230 Z" fill="#B7F34A" />
    </svg>
  )
}

function CTA({ children = 'Cribb It', className = '' }) {
  return (
    <a href="#/app/markets" className={`inline-flex items-center rounded-full bg-lime px-6 py-3 font-semibold text-obsidian transition hover:brightness-95 active:scale-[.98] ${className}`}>
      {children}
    </a>
  )
}

function TokenIcon({ symbol }) {
  return <img src={`/tokens/${ICONS[symbol]}`} alt="" width="22" height="22" loading="lazy" draggable="false"
    className="h-[22px] w-[22px] shrink-0 object-contain" />
}

export function TokenPill({ symbol, onSelect }) {
  // Wire onSelect to open/filter the token's isolated market once Milestone 02 ships.
  return (
    <button type="button" onClick={() => onSelect?.(symbol)}
      className="mx-1.5 inline-flex items-center gap-2 rounded-full border border-obsidian/15 bg-white py-1.5 pl-1.5 pr-4 font-mono text-sm text-obsidian transition hover:border-obsidian">
      <TokenIcon symbol={symbol} />{symbol}
    </button>
  )
}

function Nav() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    const esc = e => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open])
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-obsidian/10 bg-white" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:px-8">
        <a href="#" className="flex items-center gap-2.5"><Logo /><span className="display text-2xl">Cribb</span></a>
        <ul className="ml-auto mr-8 hidden items-center gap-8 md:flex">
          {NAV.map(n => <li key={n[0]}><a href={n[1]} className="text-[15px] font-medium text-slate transition hover:text-obsidian">{n[0]}</a></li>)}
        </ul>
        <div className="flex items-center gap-3">
          <CTA className="!py-2 text-sm">Cribb It</CTA>
          <button aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="drawer"
            onClick={() => setOpen(o => !o)} className={`${open ? 'open' : ''} md:hidden grid h-10 w-10 place-content-center gap-[5px]`}>
            {[0,1,2].map(i => <span key={i} className="bar block h-[2px] w-6 bg-obsidian" />)}
          </button>
        </div>
      </div>
      <nav id="drawer" role="navigation" aria-hidden={!open}
        className={`md:hidden fixed inset-x-0 bottom-0 top-16 bg-white transition-[opacity,transform] duration-300 ${open ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-2 opacity-0'}`}>
        <ul className="mx-auto max-w-7xl px-5 pt-6 md:px-8">
          {NAV.map(n => (
            <li key={n[0]} className="border-b border-obsidian/10">
              <a href={n[1]} tabIndex={open ? 0 : -1} onClick={() => setOpen(false)} className="display block py-5 text-5xl">{n[0]}</a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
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

const fmt = n => n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 2 })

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
  ['Outstanding loans', m?.loans, 'GNOT'],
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
    body: 'Every GRC20 collateral asset lives in its own compartmentalized vault. Volatility in one market never puts other pools at risk.' },
  { tag: 'Markets', shape: 'diamond', title: 'Launch a lending market in one transaction',
    body: 'Any builder, DAO, or token creator on Gno.land can spin up a dedicated borrowing market, with its own LTVs, interest curve, and oracle feed.' },
  { tag: 'Builders', shape: 'layers', title: 'Composable by design, native to Gno',
    body: 'Built in pure Gno (/p/ + /r/), so any realm can import Cribb’s lending math or query live market solvency on-chain.' },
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
                <a href="#" className="mt-8 inline-flex items-center gap-3 rounded-full bg-white py-2 pl-6 pr-2 font-medium shadow-sm ring-1 ring-obsidian/10 transition hover:ring-obsidian/30">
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

const Icon = {
  x: <path d="M18.2 2h3.3l-7.2 8.3L22.8 22h-6.6l-5.2-6.8L5 22H1.7l7.7-8.9L1.3 2h6.8l4.7 6.200L18.2 2zm-1.100 18h1.800L7 3.900H5.100L17.100 20z" />,
  github: <path d="M12 .5a11.500 11.500 0 00-3.600 22.400c.6.100.8-.2.8-.6v-2c-3.200.7-3.900-1.500-3.900-1.500-.5-1.3-1.300-1.7-1.300-1.700-1-.7.100-.7.100-.7 1.200.1 1.800 1.200 1.800 1.200 1 1.800 2.700 1.300 3.400 1 .1-.8.400-1.300.7-1.600-2.600-.3-5.300-1.300-5.300-5.700 0-1.300.5-2.300 1.200-3.100-.1-.3-.5-1.500.1-3.100 0 0 1-.3 3.200 1.200a11 11 0 015.800 0c2.200-1.500 3.200-1.200 3.200-1.200.6 1.600.2 2.800.1 3.100.8.800 1.200 1.800 1.200 3.100 0 4.400-2.700 5.400-5.300 5.700.4.400.8 1.100.8 2.200v3.200c0 .3.200.7.800.6A11.500 11.500 0 0012 .5z" />,
  explorer: <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 2c1 0 2.300 1.800 2.800 5H9.200C9.700 5.800 11 4 12 4zM4.300 11h3c0 .7.100 1.400.2 2h-3A8 8 0 014.300 11zm0 4h2.700c.4 1.400 1 2.600 1.800 3.500A8 8 0 014.300 15zM9.600 15h4.800c-.5 2.400-1.600 4-2.400 4s-1.900-1.600-2.400-4zm1.500-2c-.2-.6-.2-1.3-.2-2h2.200c0 .7 0 1.400-.2 2h-1.800zm5.300 0c.1-.6.200-1.300.2-2h3.100a8 8 0 01-.3 2h-3zm-.4-4c-.3-1.400-.8-2.600-1.500-3.500A8 8 0 0119.100 9h-3.100zM8.100 9H5a8 8 0 014.600-3.500C8.9 6.400 8.400 7.600 8.100 9zm8.200 9.500c.8-.9 1.400-2.100 1.800-3.500h2.700a8 8 0 01-4.500 3.500z" />,
}

function Footer() {
  const links = [
    ['X', env.VITE_X_URL, Icon.x], ['GitHub', env.VITE_GITHUB_URL, Icon.github], ['Onyx Explorer', env.VITE_EXPLORER_URL, Icon.explorer],
  ]
  return (
    <footer className="border-t border-obsidian/10 bg-white" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 md:flex-row md:items-center md:justify-between md:px-8">
        <div className="flex items-center gap-3"><Logo size={22} /><span className="display text-xl">Cribb Finance</span>
          <span className="text-sm text-slate">Built on Gno.land</span></div>
        <ul className="flex gap-3">
          {links.map(([name, href, path]) => (
            <li key={name}>
              <a href={href || '#'} aria-label={name} target="_blank" rel="noreferrer"
                className="grid h-10 w-10 place-content-center rounded-full border border-obsidian/15 text-obsidian transition hover:bg-obsidian hover:text-lime">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{path}</svg>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  )
}

function Landing() {
  return (<><Nav /><main><Hero /><Marquee /><Metrics /><Features /></main><Footer /></>)
}

export default function App() {
  const [h, setH] = useState(window.location.hash)
  useEffect(() => {
    const f = () => { setH(window.location.hash); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f)
  }, [])
  return h.startsWith('#/app') ? <AppShell route={h} /> : <Landing />
}
