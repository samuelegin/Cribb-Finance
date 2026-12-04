// Tiny markdown renderer for the docs (headings, paragraphs, bullet/numbered lists, tables, hr, bold, inline code, links).
// Returns { nodes, heads } where heads = [{ id, text, level }] for the sidebar and the "On this page" rail.
import { SECTIONS } from './toc.js'

const slugify = t => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const byTitle = Object.fromEntries(SECTIONS.map(s => [s.title.toLowerCase(), s.slug]))

function inline(text, key = '') {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\](?:\([^)]+\))?)/g).filter(Boolean).map((p, i) => {
    const k = `${key}-${i}`
    if (p.startsWith('**')) return <strong key={k} className="font-semibold text-obsidian">{inline(p.slice(2, -2), k)}</strong>
    if (p.startsWith('`')) return <code key={k} className="break-words rounded-md border border-obsidian/10 bg-paper px-1.5 py-0.5 font-mono text-[0.85em] text-obsidian">{p.slice(1, -1)}</code>
    const m = p.match(/^\[([^\]]+)\](?:\(([^)]+)\))?$/)
    if (m) {
      const slug = !m[2] && byTitle[m[1].toLowerCase()]
      const href = m[2] || (slug ? `#/docs/${slug}` : null)
      if (href) { const ext = /^https?:/.test(href); return <a key={k} href={href} {...(ext ? { target: '_blank', rel: 'noreferrer' } : {})} className="font-medium text-obsidian underline decoration-lime decoration-2 underline-offset-4 hover:bg-lime/30">{m[1]}</a> }
    }
    return p
  })
}

export function renderMarkdown(src) {
  const lines = src.replace(/\r/g, '').split('\n'), nodes = [], heads = [], used = {}
  let i = 0, title = '', n = 0
  const id = t => { let s = slugify(t) || 'section'; if (used[s]) s += '-' + ++used[s]; else used[s] = 1; return s }
  while (i < lines.length) {
    const l = lines[i]
    if (!l.trim()) { i++; continue }
    let m
    if ((m = l.match(/^(#{1,3}) (.+)$/))) {
      const level = m[1].length, text = m[2].trim()
      if (level === 1) title = text
      else {
        const hid = id(text); heads.push({ id: hid, text, level })
        nodes.push(level === 2
          ? <h2 key={n++} id={hid} className="group mt-14 scroll-mt-32 border-t border-obsidian/10 pt-10 text-2xl font-bold tracking-tight text-obsidian first:mt-0 first:border-0 first:pt-0 md:scroll-mt-24 md:text-[1.75rem]">{text}<Anchor id={hid} /></h2>
          : <h3 key={n++} id={hid} className="group mt-9 scroll-mt-32 text-lg font-semibold tracking-tight text-obsidian md:scroll-mt-24 md:text-xl">{text}<Anchor id={hid} /></h3>)
      }
      i++
    } else if (/^---+$/.test(l.trim())) { i++ }   // section headings already draw their own divider
    else if (l.startsWith('|')) {
      const rows = []
      while (i < lines.length && lines[i].startsWith('|')) { rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())); i++ }
      const [head, , ...body] = rows
      nodes.push(
        <div key={n++} className="mt-5 overflow-x-auto rounded-xl border border-obsidian/10">
          <table className="w-full border-collapse text-left text-[15px]">
            <thead className="bg-paper"><tr>{head.map((c, j) => <th key={j} className="px-4 py-3 font-semibold text-obsidian">{inline(c, 'h' + j)}</th>)}</tr></thead>
            <tbody>{body.map((r, a) => <tr key={a} className="border-t border-obsidian/10 align-top">{r.map((c, b) => <td key={b} className={`px-4 py-3 ${b === 0 ? "font-medium text-obsidian sm:whitespace-nowrap" : 'text-slate'}`}>{inline(c, `${a}-${b}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>)
    } else if (/^(- |\d+\. )/.test(l)) {
      const ordered = /^\d+\. /.test(l), items = []
      while (i < lines.length && /^(- |\d+\. )/.test(lines[i])) { items.push(lines[i].replace(/^(- |\d+\. )/, '')); i++ }
      const L = ordered ? 'ol' : 'ul', check = items.every(t => /^\[[ x]\] /.test(t))
      nodes.push(<L key={n++} className={`mt-4 space-y-2 text-[17px] leading-relaxed text-slate marker:text-obsidian/40 ${check ? 'list-none pl-0' : `pl-6 ${ordered ? 'list-decimal' : 'list-disc'}`}`}>{items.map((t, j) => check
        ? <li key={j} className="flex items-start gap-3"><span aria-hidden="true" className={`mt-[0.35rem] grid h-4 w-4 shrink-0 place-content-center rounded border border-obsidian/30 text-[11px] leading-none ${t[1] === 'x' ? 'bg-lime text-obsidian' : 'bg-white'}`}>{t[1] === 'x' ? '✓' : ''}</span><span>{inline(t.slice(4), 'li' + j)}</span></li>
        : <li key={j} className="pl-1">{inline(t, 'li' + j)}</li>)}</L>)
    } else {
      const buf = []
      while (i < lines.length && lines[i].trim() && !/^(#{1,3} |---+$|\||- |\d+\. )/.test(lines[i])) { buf.push(lines[i].trim()); i++ }
      const text = buf.join(' ')
      if (/^\*\*[^*]+\*\*$/.test(text) && text.includes(' = '))   // standalone formula line
        nodes.push(<div key={n++} className="mt-5 rounded-xl border border-obsidian/10 border-l-[3px] border-l-lime bg-paper px-5 py-4 font-mono text-[15px] leading-relaxed text-obsidian">{text.slice(2, -2)}</div>)
      else if (/^\*\*Important/.test(text))   // callout
        nodes.push(<div key={n++} role="note" className="mt-5 rounded-xl border border-obsidian/10 border-l-[3px] border-l-obsidian bg-paper px-5 py-4 text-[16px] leading-[1.7] text-slate">{inline(text, 'p' + n)}</div>)
      else nodes.push(<p key={n++} className="mt-4 text-[17px] leading-[1.75] text-slate">{inline(text, 'p' + n)}</p>)
    }
  }
  return { nodes, heads, title }
}

function Anchor({ id }) {
  return <a href={`#${id}`} data-anchor={id} aria-label="Link to this section" className="ml-2 text-obsidian/30 opacity-0 transition hover:text-obsidian group-hover:opacity-100">#</a>
}
