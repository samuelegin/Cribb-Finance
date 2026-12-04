import { useEffect, useMemo, useState } from 'react'
import { Nav, Footer, GITHUB_URL } from './site.jsx'
import { SECTIONS } from './docs/toc.js'
import { renderMarkdown } from './docs/markdown.jsx'

// Pages are src/docs/NN-slug.md. A section without a file renders as "being written".
const FILES = import.meta.glob('./docs/*.md', { query: '?raw', import: 'default', eager: true })
const SRC = Object.fromEntries(Object.entries(FILES).map(([p, t]) => [p.match(/\/(\d\d)-/)[1], t]))

const scrollToId = id => { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }

function Sidebar({ cur, heads, active, onPick }) {
  return (
    <nav aria-label="Documentation" className="py-6 pr-2 text-[14px]">
      <ul className="space-y-0.5">
        {SECTIONS.map(s => {
          const on = s.slug === cur.slug, live = !!SRC[s.n]
          return (
            <li key={s.slug}>
              <a href={`#/docs/${s.slug}`} onClick={onPick} aria-current={on ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 transition ${on ? 'bg-obsidian font-semibold text-white' : 'text-slate hover:bg-paper hover:text-obsidian'}`}>
                <span className={`font-mono text-[11px] ${on ? 'text-lime' : 'text-slate/60'}`}>{s.n}</span>
                <span className="min-w-0 flex-1 truncate">{s.title}</span>
                {!live && <span title="Coming soon" aria-label="Coming soon" className="h-1.5 w-1.5 shrink-0 rounded-full bg-obsidian/20" />}
              </a>
              {on && live && (
                <ul className="mb-2 ml-[1.15rem] mt-1 space-y-px border-l border-obsidian/10 pl-3">
                  {heads.filter(h => h.level === 2).map(h => (
                    <li key={h.id}><button onClick={() => { onPick?.(); scrollToId(h.id) }}
                      className={`block w-full rounded-md px-2 py-1.5 text-left leading-snug transition ${active === h.id ? 'font-semibold text-obsidian' : 'text-slate hover:text-obsidian'}`}>{h.text}</button></li>
                  ))}
                </ul>)}
            </li>)
        })}
      </ul>
    </nav>)
}

function Toc({ heads, active, className = '' }) {
  return (
    <ul className={`space-y-1 border-l border-obsidian/10 text-[13px] ${className}`}>
      {heads.map(h => (
        <li key={h.id}><button onClick={() => scrollToId(h.id)}
          className={`-ml-px block w-full border-l py-1 text-left leading-snug transition ${h.level === 3 ? 'pl-7' : 'pl-4'} ${active === h.id ? 'border-obsidian font-semibold text-obsidian' : 'border-transparent text-slate hover:text-obsidian'}`}>{h.text}</button></li>
      ))}
    </ul>)
}

export default function Docs({ route = '#/docs' }) {
  const slug = route.split('/')[2] || SECTIONS[0].slug
  const idx = Math.max(0, SECTIONS.findIndex(s => s.slug === slug)), cur = SECTIONS[idx]
  const prev = SECTIONS[idx - 1], next = SECTIONS[idx + 1]
  const page = useMemo(() => SRC[cur.n] ? renderMarkdown(SRC[cur.n]) : null, [cur.n])
  const heads = page?.heads || []
  const [menu, setMenu] = useState(false), [active, setActive] = useState('')

  useEffect(() => { document.title = `${cur.title} — Cribb Docs`; setMenu(false) }, [cur.title])
  useEffect(() => { document.body.style.overflow = menu ? 'hidden' : ''; return () => { document.body.style.overflow = '' } }, [menu])
  // Scroll-spy for the "On this page" rail.
  useEffect(() => {
    setActive(heads[0]?.id || '')
    if (!heads.length) return
    const els = heads.map(h => document.getElementById(h.id)).filter(Boolean)
    const io = new IntersectionObserver(es => { const v = es.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (v) setActive(v.target.id) }, { rootMargin: '-110px 0px -65% 0px' })
    els.forEach(e => io.observe(e)); return () => io.disconnect()
  }, [heads])
  // Heading "#" links copy-style scroll without touching the hash route.
  const onArticleClick = e => { const a = e.target.closest('a[data-anchor]'); if (a) { e.preventDefault(); scrollToId(a.dataset.anchor) } }

  return (
    <>
      <Nav active="docs" />
      {/* Mobile bar: opens the section drawer */}
      <div className="fixed inset-x-0 z-40 border-b border-obsidian/10 bg-white lg:hidden" style={{ top: 'calc(4rem + env(safe-area-inset-top))' }}>
        <button onClick={() => setMenu(m => !m)} aria-expanded={menu} className="mx-auto flex h-12 w-full max-w-7xl items-center gap-3 px-5 text-left text-sm">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h10M4 17h16" /></svg>
          <span className="font-mono text-xs text-slate">{cur.n}</span><span className="flex-1 truncate font-medium">{cur.title}</span>
          <svg width="12" height="12" viewBox="0 0 10 10" className={`transition ${menu ? 'rotate-180' : ''}`}><path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </button>
      </div>
      {menu && <div className="fixed inset-x-0 bottom-0 z-30 overflow-y-auto bg-white px-4 lg:hidden" style={{ top: 'calc(7rem + env(safe-area-inset-top))' }}><Sidebar cur={cur} heads={heads} active={active} onPick={() => setMenu(false)} /></div>}

      <div className="mx-auto flex max-w-[90rem] pt-[calc(7rem+env(safe-area-inset-top))] lg:pt-[calc(4rem+env(safe-area-inset-top))]">
        {/* Left: all sections */}
        <aside className="sticky top-16 hidden h-[calc(100svh-4rem)] w-72 shrink-0 overflow-y-auto border-r border-obsidian/10 pl-8 pr-3 lg:block">
          <Sidebar cur={cur} heads={heads} active={active} />
        </aside>

        {/* Center: article */}
        <main className="min-w-0 flex-1 px-5 pb-20 pt-8 md:px-10 lg:px-14 lg:pt-10">
          <article onClick={onArticleClick} className="mx-auto max-w-3xl">
            <div className="flex items-center gap-2 text-[13px] text-slate">
              <a href="#/docs" className="hover:text-obsidian">Docs</a><span aria-hidden="true">›</span><span className="text-obsidian">{cur.n} — {cur.title}</span>
            </div>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-obsidian md:text-5xl">{cur.title}</h1>

            {/* Mobile / tablet: collapsible on-this-page */}
            {heads.length > 0 && (
              <details className="mt-6 rounded-xl border border-obsidian/10 xl:hidden">
                <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium">On this page</summary>
                <div className="px-4 pb-3"><Toc heads={heads.filter(h => h.level === 2)} active={active} /></div>
              </details>)}

            <div className="mt-8">
              {page ? page.nodes : (
                <div className="rounded-2xl border border-dashed border-obsidian/20 bg-paper p-6 md:p-8">
                  <div className="text-lg font-semibold">This section is being written.</div>
                  <p className="mt-2 text-[15px] leading-relaxed text-slate">It will cover:</p>
                  <ul className="mt-3 grid gap-x-8 gap-y-1.5 text-[15px] text-slate sm:grid-cols-2">{cur.topics.map(t => <li key={t} className="flex gap-2"><span className="text-obsidian/30">•</span>{t}</li>)}</ul>
                </div>)}
            </div>

            {/* Prev / next */}
            <div className="mt-16 grid gap-3 border-t border-obsidian/10 pt-8 sm:grid-cols-2">
              {prev ? <a href={`#/docs/${prev.slug}`} className="rounded-xl border border-obsidian/15 p-4 transition hover:border-obsidian"><div className="text-xs text-slate">← Previous</div><div className="mt-1 font-semibold">{prev.n} — {prev.title}</div></a> : <span />}
              {next && <a href={`#/docs/${next.slug}`} className="rounded-xl border border-obsidian/15 p-4 text-right transition hover:border-obsidian sm:col-start-2"><div className="text-xs text-slate">Next →</div><div className="mt-1 font-semibold">{next.n} — {next.title}</div></a>}
            </div>
            <p className="mt-8 text-sm text-slate"><a href={GITHUB_URL} target="_blank" rel="noreferrer" className="underline decoration-lime decoration-2 underline-offset-4">Edit or report an issue on GitHub ↗</a></p>
          </article>
        </main>

        {/* Right: on this page */}
        <aside className="sticky top-16 hidden h-[calc(100svh-4rem)] w-64 shrink-0 overflow-y-auto py-10 pr-8 xl:block">
          {heads.length > 0 && <><div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate">On this page</div><Toc heads={heads} active={active} /></>}
        </aside>
      </div>
      <Footer />
    </>
  )
}
