import { useEffect, useState } from 'react'

export const ONYX_URL = (import.meta.env.VITE_EXPLORER_URL || 'https://onyx.testnets.gno.land').trim()
export const GITHUB_URL = (import.meta.env.VITE_GITHUB_URL || 'https://github.com/samuelegin/Cribb-Finance').trim()
export const X_URL = (import.meta.env.VITE_X_URL || '').trim()

// One source of truth for every nav surface (desktop bar, landing drawer, app drawer).
// ext: opens in a new tab. Internal links are hash routes handled in App.jsx.
export const NAV = [
  { label: 'Home', href: '#/', key: 'home', mobileOnly: true },
  { label: 'Markets', href: '#/app/markets', key: 'markets' },
  { label: 'Create a Cribb', href: '#/app/create', key: 'create' },
  { label: 'Docs', href: '#/docs', key: 'docs' },
  { label: 'Onyx Testnet', href: ONYX_URL, key: 'onyx', ext: true },
]
const linkProps = n => n.ext ? { target: '_blank', rel: 'noreferrer' } : {}

export function Logo({ size = 26 }) {
  return (
    <svg width={size} height={size * 0.9} viewBox="20 40 216 196" fill="none" aria-hidden="true">
      <path d="M24 105 L128 45 L232 105 L232 205 L188 230 L188 130 L128 95 L68 130 L68 230 L24 205 Z" fill="#17191C" />
      <path d="M84 145 L128 120 L172 145 L172 230 L148 230 L148 159 L128 147 L108 159 L108 230 L84 230 Z" fill="#555B62" />
      <path d="M116 178 L128 171 L140 178 L140 230 L116 230 Z" fill="#B7F34A" />
    </svg>
  )
}

export function CTA({ children = 'Cribb It', className = '' }) {
  return (
    <a href="#/app/markets" className={`inline-flex items-center rounded-full bg-lime px-6 py-3 font-semibold text-obsidian transition hover:brightness-95 active:scale-[.98] ${className}`}>
      {children}
    </a>
  )
}

// Hamburger + full-screen drawer listing every nav link. Used on the landing page, docs and inside the app (mobile only).
export function MenuButton({ active, top = 'top-[calc(4rem+env(safe-area-inset-top))]', className = '', children }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    const esc = e => e.key === 'Escape' && setOpen(false)
    const wide = () => window.innerWidth >= 768 && setOpen(false)
    window.addEventListener('keydown', esc); window.addEventListener('resize', wide)
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', esc); window.removeEventListener('resize', wide) }
  }, [open])
  return (
    <>
      <button aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="drawer"
        onClick={() => setOpen(o => !o)} className={`${open ? 'open' : ''} grid h-10 w-10 place-content-center gap-[5px] md:hidden ${className}`}>
        {[0, 1, 2].map(i => <span key={i} className="bar block h-[2px] w-6 bg-obsidian" />)}
      </button>
      <nav id="drawer" aria-label="Site menu" aria-hidden={!open}
        className={`fixed inset-x-0 bottom-0 ${top} z-50 overflow-y-auto bg-white transition-[opacity,transform] duration-300 md:hidden ${open ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-2 opacity-0'}`}>
        <ul className="mx-auto max-w-7xl px-5 pt-4 pb-10">
          {NAV.map(n => (
            <li key={n.key} className="border-b border-obsidian/10">
              <a href={n.href} {...linkProps(n)} tabIndex={open ? 0 : -1} onClick={() => setOpen(false)} aria-current={active === n.key ? 'page' : undefined}
                className={`flex items-center justify-between py-4 text-xl font-medium tracking-tight ${active === n.key ? 'text-obsidian' : 'text-slate'}`}>
                <span className="flex items-center gap-2.5">
                  {active === n.key && <span className="h-2 w-2 rounded-full bg-lime ring-1 ring-obsidian/30" />}{n.label}
                </span>
                {n.ext && <span aria-hidden="true" className="text-base text-slate">↗</span>}
              </a>
            </li>
          ))}
        </ul>
        {open && children && <div className="mx-auto max-w-7xl px-5 pb-10">{children}</div>}
      </nav>
    </>
  )
}

export function Nav({ active }) {
  const goTop = e => { if (window.location.hash === '#/' || window.location.hash === '') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) } }
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-obsidian/10 bg-white" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:px-8">
        <a href="#/" onClick={goTop} className="flex items-center gap-2.5"><Logo /><span className="display text-2xl">Cribb</span></a>
        <ul className="ml-auto mr-6 hidden items-center gap-6 md:flex">
          {NAV.filter(n => !n.mobileOnly).map(n => <li key={n.key}><a href={n.href} {...linkProps(n)} className={`text-[13px] font-medium transition hover:text-obsidian ${active === n.key ? 'text-obsidian' : 'text-slate'}`}>{n.label}</a></li>)}
        </ul>
        <div className="flex items-center gap-3">
          <CTA className="!py-2 text-sm">Cribb It</CTA>
          <MenuButton active={active} />
        </div>
      </div>
    </header>
  )
}

const Icon = {
  x: <path d="M18.2 2h3.3l-7.2 8.3L22.8 22h-6.6l-5.2-6.8L5 22H1.7l7.7-8.9L1.3 2h6.8l4.7 6.200L18.2 2zm-1.100 18h1.800L7 3.900H5.100L17.100 20z" />,
  github: <path d="M12 .5a11.500 11.500 0 00-3.600 22.400c.6.100.8-.2.8-.6v-2c-3.200.7-3.900-1.500-3.900-1.500-.5-1.300-1.300-1.700-1.300-1.700-1-.7.100-.7.100-.7 1.200.1 1.800 1.200 1.800 1.200 1 1.800 2.700 1.300 3.400 1 .1-.8.400-1.300.7-1.600-2.600-.3-5.300-1.300-5.300-5.700 0-1.300.5-2.300 1.200-3.100-.1-.3-.5-1.500.1-3.100 0 0 1-.3 3.200 1.200a11 11 0 015.800 0c2.200-1.500 3.200-1.200 3.200-1.200.6 1.600.2 2.800.1 3.100.8.800 1.200 1.800 1.200 3.100 0 4.400-2.700 5.400-5.300 5.700.4.400.8 1.100.8 2.200v3.200c0 .3.200.7.800.6A11.500 11.500 0 0012 .5z" />,
  explorer: <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 2c1 0 2.300 1.800 2.800 5H9.200C9.700 5.800 11 4 12 4zM4.300 11h3c0 .7.100 1.400.2 2h-3A8 8 0 014.300 11zm0 4h2.700c.4 1.400 1 2.600 1.800 3.500A8 8 0 014.300 15zM9.600 15h4.800c-.5 2.400-1.600 4-2.400 4s-1.900-1.600-2.400-4zm1.500-2c-.2-.6-.2-1.300-.2-2h2.200c0 .7 0 1.400-.2 2h-1.800zm5.300 0c.1-.6.200-1.300.2-2h3.100a8 8 0 01-.3 2h-3zm-.4-4c-.3-1.400-.8-2.600-1.500-3.500A8 8 0 0119.100 9h-3.100zM8.100 9H5a8 8 0 014.600-3.500C8.900 6.400 8.400 7.600 8.100 9zm8.200 9.500c.8-.9 1.400-2.100 1.800-3.500h2.700a8 8 0 01-4.500 3.500z" />,
}

export function Footer() {
  // Only render links that actually go somewhere (no dead "#" icons).
  const links = [['X', X_URL, Icon.x], ['GitHub', GITHUB_URL, Icon.github], ['Onyx Explorer', ONYX_URL, Icon.explorer]].filter(l => l[1])
  return (
    <footer className="border-t border-obsidian/10 bg-white" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 md:flex-row md:items-center md:justify-between md:px-8">
        <div className="flex items-center gap-3"><Logo size={22} /><span className="display text-xl">Cribb Finance</span>
          <span className="text-sm text-slate">Built on Gno.land</span></div>
        <ul className="flex gap-3">
          {links.map(([name, href, path]) => (
            <li key={name}>
              <a href={href} aria-label={name} target="_blank" rel="noreferrer"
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
