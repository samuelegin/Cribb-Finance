// Pure data helpers for the interest-rate chart. No React, so they are unit-tested directly.
// The rate model is the realm's kinked curve (see pcribb BorrowRate):
//   u <= kink : base + slopeLow  * (u / kink)
//   u >  kink : base + slopeLow  + slopeHigh * ((u - kink) / (1 - kink))
// All inputs are fractions (0.02 = 2%), exactly what lib/views.js produces.
export const rateAt = (m, u) => u <= m.kink ? m.base + m.sl * (u / m.kink) : m.base + m.sl + m.sh * ((u - m.kink) / (1 - m.kink))

// Round axis scale: the smallest "nice" step (1, 2, 2.5, 5 x 10^k) that gives at most 5 intervals.
export function niceScale(max) {
  const raw = max > 0 ? max / 5 : 0.2, pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 2.5, 5, 10].map(f => f * pow).find(v => v >= raw - 1e-12)
  const n = Math.max(1, Math.ceil(max / step - 1e-9))
  return { step, top: step * n, n }
}

// Points for the chart. The model has a true corner at the kink. Within a very small window around it
// (<= 2% utilization either side) the points follow a quadratic Bezier whose control point is the exact kink point, so the
// line reads as one smooth curve and stays within about 2% of the axis height of the real model (the corner is rounded, never moved). Everywhere else the
// points are the exact model. The kink, the tooltip and the current-utilization dot always use rateAt().
export function curveSeries(m, n = 120) {
  const k = m.kink, d = Math.min(0.02, k / 2, (1 - k) / 2), a = k - d, b = k + d
  const pts = []
  for (let i = 0; i <= n; i++) { const u = i / n; if (u < a || u > b) pts.push({ u, r: rateAt(m, u) }) }
  const p0 = [a, rateAt(m, a)], p1 = [k, rateAt(m, k)], p2 = [b, rateAt(m, b)]
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, w0 = (1 - t) * (1 - t), w1 = 2 * (1 - t) * t, w2 = t * t
    pts.push({ u: w0 * p0[0] + w1 * p1[0] + w2 * p2[0], r: w0 * p0[1] + w1 * p1[1] + w2 * p2[1] })
  }
  return pts.sort((x, y) => x.u - y.u)
}

export const axisPct = v => { const p = v * 100; return `${p < 10 && p !== 0 ? p.toFixed(1) : Math.round(p)}%` }
