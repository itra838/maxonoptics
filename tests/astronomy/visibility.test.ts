import { describe, expect, it } from 'vitest'
import { makeObserver, nightWindow } from '@/lib/astronomy/ephemeris'
import { tonightNoon } from '@/lib/astronomy/time'
import { altitudeFnFor, bestMonths, frameCorners, nightCurve, offsetToRaDec } from '@/lib/astronomy/visibility'

const obs = makeObserver(40, -105)
const tz = 'America/Denver'

describe('visibility', () => {
  it('maps tangent-plane offsets back to RA/Dec', () => {
    expect(offsetToRaDec(10, 20, 0, 0)).toEqual([10, 20])
    const [ra, dec] = offsetToRaDec(10, 0, 1, 0) // 1° east on the equator
    expect(ra).toBeCloseTo(11, 2)
    expect(dec).toBeCloseTo(0, 5)
    const [, dn] = offsetToRaDec(10, 0, 0, 1) // 1° north
    expect(dn).toBeCloseTo(1, 2)
  })

  it('rotating a frame by 90° swaps its extent', () => {
    const span = (c: [number, number][]) => [Math.max(...c.map((p) => p[0])) - Math.min(...c.map((p) => p[0])), Math.max(...c.map((p) => p[1])) - Math.min(...c.map((p) => p[1]))]
    const [w0, h0] = span(frameCorners(100, 0, 3, 2, 0))
    const [w90, h90] = span(frameCorners(100, 0, 3, 2, 90))
    expect(w0).toBeCloseTo(3, 1)
    expect(h0).toBeCloseTo(2, 1)
    expect(w90).toBeCloseTo(2, 1)
    expect(h90).toBeCloseTo(3, 1)
  })

  it('finds an evening peak and dark window for the Double Cluster in December', () => {
    const noon = tonightNoon(new Date('2026-12-21T19:00:00Z'), tz)
    const w = nightWindow(noon, obs)
    const alt = altitudeFnFor({ id: 'NGC 869', ra: 2.33, dec: 57.1 }, obs)!
    const c = nightCurve(alt, w, obs, 30)
    expect(c.peak.alt).toBeGreaterThan(65)
    expect(c.windows.length).toBeGreaterThan(0)
  })

  it('ranks winter months best for Orion and summer for Sagittarius', () => {
    const m42 = bestMonths(altitudeFnFor({ id: 'M42', ra: 5.59, dec: -5.39 }, obs)!, obs, tz, 2026)
    const m8 = bestMonths(altitudeFnFor({ id: 'M8', ra: 18.06, dec: -24.38 }, obs)!, obs, tz, 2026)
    const top = (ms: typeof m42) => [...ms].sort((a, b) => b.meanAlt - a.meanAlt)[0].month
    expect([0, 1, 11]).toContain(top(m42))
    expect([5, 6, 7]).toContain(top(m8))
  })

  it('uses live ephemeris for planets', () => {
    expect(altitudeFnFor({ id: 'saturn' }, obs)).not.toBeNull()
    expect(altitudeFnFor({ id: 'nope' }, obs)).toBeNull()
  })
})
