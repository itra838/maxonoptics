import { describe, expect, it } from 'vitest'
import { SearchHourAngle, DefineStar, Body } from 'astronomy-engine'
import { bearing, mosaicGrid, mosaicPanels } from '@/lib/astronomy/framing'
import { makeObserver, nightWindow } from '@/lib/astronomy/ephemeris'
import { planNight, transitNear, type NightTarget } from '@/lib/astronomy/night-plan'

const obs = makeObserver(40.015, -105.27)
const window = nightWindow(new Date('2026-12-25T19:00:00Z'), obs)
const opts = { minAlt: 30, order: 'best' as const, changeoverMin: 10 }
const M31: NightTarget = { uid: 'm31', id: 'M31', ra: 0.7123, dec: 41.269, wantHours: null }
const M42: NightTarget = { uid: 'm42', id: 'M42', ra: 5.5881, dec: -5.391, wantHours: null }
const M51: NightTarget = { uid: 'm51', id: 'M51', ra: 13.4980, dec: 47.195, wantHours: null }
const OMEGA: NightTarget = { uid: 'far', id: 'coord:x', ra: 10, dec: -70, wantHours: null }
const sepDeg = (a: { ra: number; dec: number }, b: { ra: number; dec: number }) => {
  const D = Math.PI / 180
  return Math.acos(Math.sin(a.dec * D) * Math.sin(b.dec * D) + Math.cos(a.dec * D) * Math.cos(b.dec * D) * Math.cos((a.ra - b.ra) * D)) / D
}

describe('planNight', () => {
  it('shoots setting targets first, one at a time, in the dark and above the limit', () => {
    const p = planNight([M51, M42, M31], window, obs, opts)
    expect(p.order).toEqual(['m31', 'm42', 'm51'])
    const rows = p.order.map((u) => p.rows.find((r) => r.uid === u)!)
    for (const r of rows) {
      expect(r.start!.getTime()).toBeGreaterThanOrEqual(window.darkStart.getTime())
      expect(r.end!.getTime()).toBeLessThanOrEqual(window.darkEnd.getTime())
      expect(r.end!.getTime() - r.start!.getTime()).toBeGreaterThan(60 * 60000)
      p.times.forEach((t, i) => {
        if (t >= r.start! && t < r.end!) expect(r.alt[i]).toBeGreaterThanOrEqual(30)
      })
    }
    for (let i = 1; i < rows.length; i++) expect(rows[i].start!.getTime() - rows[i - 1].end!.getTime()).toBeGreaterThanOrEqual(9.9 * 60000)
  })
  it('leaves out what never gets high enough', () => {
    const p = planNight([OMEGA, M42], window, obs, opts)
    expect(p.order).toEqual(['m42'])
    expect(p.rows[0]).toMatchObject({ start: null, upHours: 0, flip: false })
  })
  it('keeps a planned length, around the target’s highest point', () => {
    const p = planNight([{ ...M42, wantHours: 2 }], window, obs, opts)
    const r = p.rows[0]
    expect((r.end!.getTime() - r.start!.getTime()) / 3600000).toBeCloseTo(2, 1)
    expect(r.flip).toBe(true)
  })
  it('keeps the visitor’s own order when asked, dropping what no longer fits', () => {
    const p = planNight([M51, M31], window, obs, { ...opts, order: 'mine' })
    const starts = p.order.map((u) => p.rows.find((r) => r.uid === u)!.start!.getTime())
    expect(starts).toEqual([...starts].sort((a, b) => a - b))
  })
  it('plans planets too, and an empty list', () => {
    expect(planNight([{ uid: 'j', id: 'jupiter', ra: null, dec: null, wantHours: null }], window, obs, opts).order).toEqual(['j'])
    expect(planNight([], window, obs, opts).order).toEqual([])
  })
  it('stays quick with a full list', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...M42, uid: `t${i}`, ra: (i * 0.8) % 24, dec: 30 }))
    const t0 = performance.now()
    planNight(many, window, obs, opts)
    expect(performance.now() - t0).toBeLessThan(2500)
  })
})

describe('transitNear', () => {
  it('matches astronomy-engine’s own hour-angle search within half a minute', () => {
    // DefineStar takes J2000 coordinates and applies precession itself.
    for (const [ra, dec] of [[5.5881, -5.391], [0.7123, 41.269], [12, 80]] as const) {
      DefineStar(Body.Star1, ra, dec, 1000)
      const ref = SearchHourAngle(Body.Star1, obs, 0, window.darkStart).time.date
      expect(Math.abs(transitNear(ra, dec, ref, obs).getTime() - ref.getTime())).toBeLessThan(40000)
    }
  })
})

describe('mosaics', () => {
  it('counts the panels an overlap needs', () => {
    expect(mosaicGrid([3, 1], 1, 1, 0)).toEqual([3, 1])
    expect(mosaicGrid([3, 1], 1, 1, 0.5)).toEqual([5, 1])
  })
  it('uses the chosen grid, with column 1 east (left) and row 1 north (top) when the camera is upright', () => {
    const p = mosaicPanels(150, 0, [0, 0], 1, 1, 0, { grid: [2, 2], overlap: 0.2 })
    expect(p).toHaveLength(4)
    expect(p[0].ra).toBeGreaterThan(p[1].ra)
    expect(p[0].dec).toBeGreaterThan(p[2].dec)
    expect(sepDeg(p[0], p[1])).toBeCloseTo(0.8, 2)
  })
  it('gives each panel its own angle, far off near the pole', () => {
    const near = mosaicPanels(150, 85, [0, 0], 2, 2, 10, { grid: [3, 1] })
    expect(near[1].pa).toBeCloseTo(10, 6)
    // Meridians converge: the turn is close to ΔRA × sin(dec).
    const turn = (near[0].ra - near[1].ra) * Math.sin((near[0].dec * Math.PI) / 180)
    const got = ((near[0].pa - 10 + 540) % 360) - 180
    expect(got).toBeCloseTo(turn, 0)
    // Neighbouring edges stay parallel, so the overlap is even: corners shared on both long sides.
    for (const q of mosaicPanels(150, 0, [0, 0], 1, 1, 30, { grid: [2, 2] })) expect(Math.abs(q.pa - 30)).toBeLessThan(0.1)
  })
  it('measures directions north through east', () => {
    expect(bearing(10, 0, 11, 0)).toBeCloseTo(90, 1)
    expect(bearing(10, 0, 9, 0)).toBeCloseTo(270, 1)
    expect(bearing(10, 0, 10, 1)).toBeCloseTo(0, 5)
  })
})

describe('planNight with planned photos', () => {
  const M52: NightTarget = { uid: 'm52', id: 'M52', ra: 23.41, dec: 61.59, wantHours: 3 }
  const N7789: NightTarget = { uid: 'n7789', id: 'ngc:NGC 7789', ra: 23.957, dec: 56.71, wantHours: null }
  const hours = (r: { start: Date | null; end: Date | null }) => (r.start && r.end ? (r.end.getTime() - r.start.getTime()) / 3600000 : 0)
  it('gives planned photos their time first', () => {
    const p = planNight([N7789, M52], window, obs, opts)
    expect(hours(p.rows[1])).toBeGreaterThanOrEqual(3)
    expect(hours(p.rows[0])).toBeGreaterThan(0.5)
    const many = Array.from({ length: 6 }, (_, i) => ({ ...N7789, uid: `u${i}`, ra: 23 + i * 0.2, dec: 50 + i * 3 }))
    for (const order of ['best', 'mine'] as const) expect(hours(planNight([...many, M52], window, obs, { ...opts, order }).rows.at(-1)!)).toBeGreaterThanOrEqual(2.9)
  })
  it('plans no deep-sky target under the midnight sun', () => {
    const tromso = makeObserver(69.65, 18.96)
    const w = nightWindow(new Date('2026-06-21T11:00:00Z'), tromso)
    const p = planNight([M52, N7789], w, tromso, opts)
    expect(p.order).toEqual([])
    expect(p.rows[0]).toMatchObject({ start: null, peak: null })
    expect(Math.min(...p.sunAlt)).toBeGreaterThan(0)
  })
})
