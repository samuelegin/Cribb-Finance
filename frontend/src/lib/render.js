// Parser for the realm's ONLY read endpoint, Render(path) (r/…/cribb/render.gno). Its output is Markdown:
//   "Markets: N  |  Total accounted cash (ugnot): C"
//   per market:  "## Market <id>" followed by "- collateral token: …", "- supply assets: …", "- borrow assets: …",
//   "- reserves: …", "- cash: …", "- bad debt written off: …",
//   "- paused: yes|no  oracle tripped: yes|no  has price: yes|no"
// Anything that does not match makes the parser throw rather than guess.
const u = s => { if (!/^\d+$/.test(s)) throw new Error('Render format changed: bad number'); return BigInt(s) }
const yn = s => { if (s === 'yes') return true; if (s === 'no') return false; throw new Error('Render format changed: bad flag') }

export function parseRender(md) {
  const head = md.match(/^Markets: (\d+)\s+\|\s+Total accounted cash \(ugnot\): (\d+)/m)
  if (!head) throw new Error('Render format changed: header not found')
  const count = Number(head[1]), totalCash = u(head[2])
  const blocks = md.split(/^## Market /m).slice(1)
  if (blocks.length !== count) throw new Error(`Render format changed: header says ${count} markets, found ${blocks.length}`)
  const markets = blocks.map(b => {
    const g = re => { const m = b.match(re); if (!m) throw new Error('Render format changed: missing field'); return m }
    return {
      id: Number(g(/^(\d+)/)[1]),
      path: g(/^- collateral token: (.+)$/m)[1].trim(),
      totalSupplyAssets: u(g(/^- supply assets: (\d+)$/m)[1]),
      totalBorrowAssets: u(g(/^- borrow assets: (\d+)$/m)[1]),
      reserves: u(g(/^- reserves: (\d+)$/m)[1]),
      cash: u(g(/^- cash: (\d+)$/m)[1]),
      badDebt: u(g(/^- bad debt written off: (\d+)$/m)[1]),
      paused: yn(g(/^- paused: (yes|no)\s/m)[1]),
      tripped: yn(g(/oracle tripped: (yes|no)/)[1]),
      hasPrice: yn(g(/has price: (yes|no)/)[1]),
    }
  })
  return { markets, totalCash }
}
