import test from 'node:test'
import assert from 'node:assert/strict'
import { curveSeries, rateAt, axisPct, niceScale } from '../src/lib/curve.js'

const m = { base: 0.02, sl: 0.06, sh: 0.6, kink: 0.8 }   // the create-market defaults

test('rateAt matches the kinked model', () => {
  assert.equal(rateAt(m, 0), 0.02)
  assert.ok(Math.abs(rateAt(m, 0.8) - 0.08) < 1e-12)
  assert.ok(Math.abs(rateAt(m, 1) - 0.68) < 1e-12)
  assert.ok(Math.abs(rateAt(m, 0.4) - 0.05) < 1e-12)
})

test('series: sorted, spans 0..1 and starts/ends on the exact model', () => {
  const s = curveSeries(m)
  assert.equal(s[0].u, 0); assert.equal(s[s.length - 1].u, 1)
  assert.equal(s[0].r, 0.02); assert.ok(Math.abs(s[s.length - 1].r - 0.68) < 1e-12)
  for (let i = 1; i < s.length; i++) assert.ok(s[i].u >= s[i - 1].u, 'sorted by utilization')
  assert.ok(!s.some(p => Number.isNaN(p.u) || Number.isNaN(p.r)))
})

test('series: exact outside the kink window, within 2 percentage points of the model inside it', () => {
  const s = curveSeries(m)
  let worst = 0
  for (const p of s) worst = Math.max(worst, Math.abs(p.r - rateAt(m, p.u)))
  assert.ok(worst < 0.02, `max deviation ${worst}`)
  for (const p of s) if (p.u < 0.78 || p.u > 0.82) assert.ok(Math.abs(p.r - rateAt(m, p.u)) < 1e-12)
})

test('series: extreme kinks and flat curves stay finite', () => {
  for (const kink of [0.01, 0.5, 0.99]) {
    const s = curveSeries({ base: 0, sl: 0.1, sh: 1, kink })
    assert.ok(s.every(p => Number.isFinite(p.u) && Number.isFinite(p.r)))
  }
  assert.ok(curveSeries({ base: 0, sl: 0, sh: 0, kink: 0.5 }).every(p => Number.isFinite(p.r)))
})

test('niceScale gives round ticks covering the max', () => {
  assert.deepEqual(niceScale(0.68), { step: 0.2, top: 0.8, n: 4 })
  const s = niceScale(0.0731); assert.ok(s.top >= 0.0731 && s.n <= 5)
  assert.ok(niceScale(7.3).top >= 7.3)
  assert.ok(niceScale(0).top > 0)
})

test('axisPct formats compactly', () => {
  assert.equal(axisPct(0), '0%'); assert.equal(axisPct(0.025), '2.5%'); assert.equal(axisPct(0.68), '68%'); assert.equal(axisPct(1), '100%')
})
