// Post-build SEO step. Runs after `vite build` and writes into dist/:
//   - /docs/<slug>/index.html  crawlable static copy of each docs page (same text as the app)
//   - /sitemap.xml, /robots.txt
//   - replaces __SITE_URL__ in dist/index.html
// Set SITE_URL at build time to use a custom domain, e.g. SITE_URL=https://cribb.finance
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const SITE = (process.env.SITE_URL || 'https://cribb-finance.vercel.app').replace(/\/+$/, '')
const GITHUB = 'https://github.com/samuelegin/Cribb-Finance'
if (!existsSync(join(dist, 'index.html'))) { console.error('seo: dist/index.html missing; run vite build first'); process.exit(1) }

const tocSrc = readFileSync(join(root, 'src/docs/toc.js'), 'utf8')
const SECTIONS = [...tocSrc.matchAll(/\{ n: '(\d\d)', slug: '([^']+)', title: '((?:[^'\\]|\\.)*)'/g)]
  .map(m => ({ n: m[1], slug: m[2], title: m[3].replace(/\\'/g, "'") }))
const files = Object.fromEntries(readdirSync(join(root, 'src/docs')).filter(f => /^\d\d-.*\.md$/.test(f)).map(f => [f.slice(0, 2), readFileSync(join(root, 'src/docs', f), 'utf8')]))

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const slugify = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const plain = s => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, '').replace(/\s+/g, ' ').trim()

function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>')
}

function toHtml(md) {
  const lines = md.split('\n'); const out = []; const seen = {}; let i = 0
  const id = t => { let b = slugify(t) || 'section', k = b, n = 2; while (seen[k]) k = b + '-' + n++; seen[k] = 1; return k }
  while (i < lines.length) {
    const l = lines[i]
    if (!l.trim()) { i++; continue }
    if (l.startsWith('```')) { const b = []; i++; while (i < lines.length && !lines[i].startsWith('```')) b.push(lines[i++]); i++; out.push(`<pre><code>${esc(b.join('\n'))}</code></pre>`); continue }
    const h = l.match(/^(#{1,3}) (.*)/)
    if (h) { const lv = h[1].length, t = h[2]; out.push(lv === 1 ? `<h1>${inline(t)}</h1>` : `<h${lv} id="${id(t)}">${inline(t)}</h${lv}>`); i++; continue }
    if (/^---+$/.test(l.trim())) { out.push('<hr>'); i++; continue }
    if (l.startsWith('|')) {
      const rows = []; while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()))
      const [head, , ...body] = rows
      out.push(`<table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`); continue
    }
    if (/^(- |\d+\. )/.test(l)) {
      const ordered = /^\d+\. /.test(l), items = []
      while (i < lines.length && /^(- |\d+\. )/.test(lines[i])) items.push(lines[i++].replace(/^(- |\d+\. )/, '').replace(/^\[[ x]\] /, ''))
      const tag = ordered ? 'ol' : 'ul'; out.push(`<${tag}>${items.map(t => `<li>${inline(t)}</li>`).join('')}</${tag}>`); continue
    }
    const buf = []; while (i < lines.length && lines[i].trim() && !/^(#{1,3} |---+$|\||- |\d+\. |```)/.test(lines[i])) buf.push(lines[i++].trim())
    out.push(`<p>${inline(buf.join(' '))}</p>`)
  }
  return out.join('\n')
}

function describe(md, fallback) {
  const body = md.split('\n').filter(l => l.trim() && !l.startsWith('#') && !l.startsWith('|') && !l.startsWith('>') && !/^---/.test(l.trim()) && !l.startsWith('```') && !/^[-\d]+[.)]? /.test(l))
  const t = plain(body[0] || fallback)
  return t.length > 158 ? t.slice(0, 155).replace(/\s+\S*$/, '') + '…' : t
}

const CSS = `:root{color-scheme:light dark;--bg:#fff;--fg:#111;--mut:#555;--line:#e3e3e3;--soft:#f5f5f2;--lime:#c6f432}@media(prefers-color-scheme:dark){:root{--bg:#0f0f0f;--fg:#f2f2f2;--mut:#aaa;--line:#2a2a2a;--soft:#1a1a1a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.7 Inter,system-ui,sans-serif}a{color:inherit;text-decoration-color:var(--lime);text-decoration-thickness:2px;text-underline-offset:4px}
header{border-bottom:1px solid var(--line)}.wrap{max-width:860px;margin:0 auto;padding:0 16px}.bar{display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:14px 0}.brand{font-weight:800;font-size:1.3rem;text-decoration:none}
main{padding:24px 0 48px}h1{font-size:2rem;line-height:1.2}h2{margin-top:2.4rem;padding-top:1.6rem;border-top:1px solid var(--line);font-size:1.5rem}h3{margin-top:1.8rem;font-size:1.15rem}p,li{color:var(--mut)}code{background:var(--soft);border:1px solid var(--line);border-radius:6px;padding:1px 5px;font-size:.88em;overflow-wrap:anywhere}pre{background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:12px;overflow:auto}pre code{border:0;padding:0}
table{display:block;overflow-x:auto;border-collapse:collapse;border:1px solid var(--line);border-radius:10px}th,td{padding:8px 12px;border-top:1px solid var(--line);text-align:left;vertical-align:top;color:var(--mut)}th{background:var(--soft);color:var(--fg);border-top:0}
.cta{display:inline-block;background:var(--lime);color:#111;font-weight:600;border-radius:999px;padding:6px 16px;text-decoration:none}nav.all ul{columns:2;list-style:none;padding:0}nav.all li{break-inside:avoid;padding:2px 0}.pn{display:flex;justify-content:space-between;gap:12px;margin-top:2.5rem;flex-wrap:wrap}footer{border-top:1px solid var(--line);padding:20px 0;color:var(--mut);font-size:.9rem}@media(max-width:560px){nav.all ul{columns:1}}`

const url = p => `${SITE}${p}`
const live = SECTIONS.filter(s => files[s.n])

function page(s, idx) {
  const md = files[s.n], h1 = (md.match(/^# (.*)/m) || [, `${s.n} — ${s.title}`])[1]
  const title = `${s.title} — Cribb Finance Docs`, desc = describe(md, `${s.title} documentation for Cribb Finance, isolated lending on Gno.land.`)
  const prev = live[idx - 1], next = live[idx + 1], canon = url(`/docs/${s.slug}/`)
  const ld = { '@context': 'https://schema.org', '@type': 'TechArticle', headline: h1, description: desc, url: canon, inLanguage: 'en', isPartOf: { '@type': 'WebSite', name: 'Cribb Finance', url: SITE }, publisher: { '@type': 'Organization', name: 'Cribb Finance', url: SITE } }
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canon}"><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<meta property="og:type" content="article"><meta property="og:site_name" content="Cribb Finance"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canon}"><meta property="og:image" content="${url('/images/hero/hero-1280.webp')}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}">
<script type="application/ld+json">${JSON.stringify(ld)}</script><style>${CSS}</style></head>
<body><header><div class="wrap bar"><a class="brand" href="/">Cribb</a><span><a href="/#/docs/${s.slug}">Interactive docs</a> · <a href="/#/app/markets">Launch app</a> · <a href="${GITHUB}" rel="noopener">GitHub</a></span></div></header>
<main class="wrap"><p><a href="/docs/">Documentation</a> › ${esc(s.title)}</p>
${toHtml(md)}
<div class="pn"><span>${prev ? `<a href="/docs/${prev.slug}/">← ${prev.n} — ${esc(prev.title)}</a>` : ''}</span><span>${next ? `<a href="/docs/${next.slug}/">${next.n} — ${esc(next.title)} →</a>` : ''}</span></div>
<p><a class="cta" href="/#/docs/${s.slug}">Open the interactive docs</a></p></main>
<footer><div class="wrap">Cribb Finance is experimental, unaudited testnet software on Gno.land Onyx. Do not use real funds.</div></footer></body></html>`
}

function indexPage() {
  const title = 'Cribb Finance Documentation — Isolated Lending on Gno.land', desc = 'Documentation for Cribb Finance: isolated GNOT lending markets with GRC20 collateral on Gno.land. Architecture, oracle, risk, security and integration guides.'
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url('/docs/')}"><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url('/docs/')}"><meta property="og:image" content="${url('/images/hero/hero-1280.webp')}"><style>${CSS}</style></head>
<body><header><div class="wrap bar"><a class="brand" href="/">Cribb</a><span><a href="/#/docs">Interactive docs</a> · <a href="${GITHUB}" rel="noopener">GitHub</a></span></div></header>
<main class="wrap"><h1>Cribb Finance Documentation</h1><p>${esc(desc)}</p><nav class="all" aria-label="Documentation"><ul>${live.map(s => `<li><a href="/docs/${s.slug}/">${s.n} — ${esc(s.title)}</a></li>`).join('')}</ul></nav></main>
<footer><div class="wrap">Experimental, unaudited testnet software. Do not use real funds.</div></footer></body></html>`
}

for (const [i, s] of live.entries()) { const d = join(dist, 'docs', s.slug); mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'index.html'), page(s, i)) }
mkdirSync(join(dist, 'docs'), { recursive: true }); writeFileSync(join(dist, 'docs/index.html'), indexPage())

const today = new Date().toISOString().slice(0, 10)
const urls = ['/', '/docs/', ...live.map(s => `/docs/${s.slug}/`)]
writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${url(u)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`)
writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${url('/sitemap.xml')}\n`)

const ip = join(dist, 'index.html'); writeFileSync(ip, readFileSync(ip, 'utf8').replaceAll('__SITE_URL__', SITE))
console.log(`seo: ${live.length} docs pages, sitemap (${urls.length} urls), robots.txt, site=${SITE}`)
