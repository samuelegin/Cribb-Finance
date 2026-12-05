import { useId, useMemo } from 'react'
import { Area, AreaChart, CartesianGrid, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { curveSeries, niceScale, rateAt, axisPct } from './lib/curve.js'

// Interest-rate chart (Recharts). Data is the exact kinked rate model; see lib/curve.js.
const OBSIDIAN = '#11151C', SLATE = '#4A515D', LIME = '#B8F328'
const MONO = 'JetBrains Mono, ui-monospace, monospace'
const tick = { fontSize: 11, fill: SLATE, fontFamily: MONO }

function Tip({ active, payload, m }) {
  if (!active || !payload?.length) return null
  const u = payload[0].payload.u
  return (
    <div className="rounded-lg border border-obsidian/10 bg-white px-3 py-2 font-mono text-xs shadow-lg">
      <div className="text-slate">Utilization <span className="font-semibold text-obsidian">{(u * 100).toFixed(1)}%</span></div>
      <div className="text-slate">Borrow APR <span className="font-semibold text-obsidian">{(rateAt(m, u) * 100).toFixed(2)}%</span></div>
    </div>)
}

export default function RateCurve({ m, u }) {
  const gid = useId().replace(/:/g, '')
  const data = useMemo(() => curveSeries(m), [m.base, m.sl, m.sh, m.kink])
  const { step, top, n } = useMemo(() => niceScale(rateAt(m, 1)), [m.base, m.sl, m.sh, m.kink])
  const yTicks = Array.from({ length: n + 1 }, (_, i) => step * i)
  const uc = Math.min(1, Math.max(0, u))
  const label = `Borrow rate curve. Base ${axisPct(m.base)}, ${axisPct(m.base + m.sl)} at the ${axisPct(m.kink)} utilization kink, ${axisPct(rateAt(m, 1))} at 100% utilization. Current utilization ${axisPct(uc)}.`
  return (
    <div role="img" aria-label={label} className="h-[210px] w-full sm:h-[290px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 14, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`g${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={LIME} stopOpacity="0.5" />
              <stop offset="1" stopColor={LIME} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={OBSIDIAN} strokeOpacity={0.08} />
          <XAxis dataKey="u" type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={axisPct} tick={tick} tickLine={false} axisLine={{ stroke: OBSIDIAN, strokeOpacity: 0.25 }} padding={{ left: 0, right: 0 }} />
          <YAxis type="number" domain={[0, top]} ticks={yTicks} tickFormatter={axisPct} tick={tick} tickLine={false} axisLine={false} width={44} />
          <ReferenceArea x1={m.kink} x2={1} fill={OBSIDIAN} fillOpacity={0.035} ifOverflow="hidden" />
          <ReferenceLine x={m.kink} stroke={SLATE} strokeDasharray="3 4" strokeOpacity={0.7}
            label={{ value: `kink ${axisPct(m.kink)}`, position: 'insideTopLeft', fill: SLATE, fontSize: 11, fontFamily: MONO, dx: -62, dy: 2 }} />
          <Tooltip content={<Tip m={m} />} cursor={{ stroke: OBSIDIAN, strokeOpacity: 0.3, strokeDasharray: '2 3' }} isAnimationActive={false} />
          <Area type="monotone" dataKey="r" stroke={OBSIDIAN} strokeWidth={2.5} fill={`url(#g${gid})`} dot={false} activeDot={false} isAnimationActive={false} />
          <ReferenceDot x={uc} y={rateAt(m, uc)} r={10} fill={LIME} fillOpacity={0.3} stroke="none" ifOverflow="visible" />
          <ReferenceDot x={uc} y={rateAt(m, uc)} r={5} fill={LIME} stroke={OBSIDIAN} strokeWidth={2} ifOverflow="visible" />
        </AreaChart>
      </ResponsiveContainer>
    </div>)
}
