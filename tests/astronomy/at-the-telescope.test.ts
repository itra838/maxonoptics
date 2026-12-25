import { describe, expect, it } from 'vitest'
import { makeObserver, nightWindow } from '@/lib/astronomy/ephemeris'
import { focusStars, isCloseDouble } from '@/lib/astronomy/focus-star'
import { goNoGo } from '@/lib/astronomy/go-nogo'
import { brightNight, countdown, nightEvents, whatNow } from '@/lib/astronomy/night-companion'
import { clockText, polarView, scopeAngle } from '@/lib/astronomy/polar-align'
import { fistsText, seenAngle, starHop, wayText } from '@/lib/astronomy/star-hop'
import { STARS } from '@/lib/astronomy/star-catalog'
import type { HourCell } from '@/lib/sky-planner/sky-model'

const BOULDER = makeObserver(40.015, -105.27)
const SANTIAGO = makeObserver(-33.45, -70.67)
const at = (iso: string) => new Date(iso)

describe('polar alignment', () => {
  it('places Polaris about 37 arcminutes from the pole in 2026, not where J2000 has it', () => {
    const v = polarView(at('2026-12-25T03:00:00Z'), BOULDER, 1.6)
    expect(v.star.dist * 60).toBeGreaterThan(36.5)
    expect(v.star.dist * 60).toBeLessThan(38)
  })
  it('has Polaris above the pole by eye at hour angle 0 and to the left of it six hours later', () => {
    const t0 = at('2026-12-25T03:00:00Z').getTime()
    const start = polarView(new Date(t0), BOULDER, 1.6).hourAngle
    const upper = new Date(t0 + (24 - start) * 3600000 * 0.99727)
    const top = polarView(upper, BOULDER, 1.6).star.angle
    expect(Math.min(top, 360 - top)).toBeLessThan(0.5)
    expect(polarView(new Date(upper.getTime() + 6 * 3590170), BOULDER, 1.6).star.angle).toBeCloseTo(270, 0)
  })
  it('turns the other way facing south', () => {
    const a = polarView(at('2026-12-25T03:00:00Z'), SANTIAGO, 3)
    const b = polarView(at('2026-12-25T04:00:00Z'), SANTIAGO, 3)
    expect(a.star.name).toBe('Sigma Octantis')
    expect(a.star.dist).toBeGreaterThan(1.05)
    expect(a.star.dist).toBeLessThan(1.25)
    expect((b.star.angle - a.star.angle + 360) % 360).toBeCloseTo(15.04, 1)
    expect(a.field.length).toBeGreaterThan(0)
  })
  it('reads angles as a clock face', () => {
    expect(clockText(0)).toBe('12:00')
    expect(clockText(135)).toBe('4:30')
    expect(clockText(359.99)).toBe('12:00')
    expect(scopeAngle(270)).toBe(90)
  })
})

describe('focus stars', () => {
  it('are high, bright and single', () => {
    const list = focusStars(5.588, -5.39, at('2026-12-25T05:30:00Z'), BOULDER)
    expect(list.length).toBeGreaterThan(0)
    for (const s of list) {
      expect(s.alt).toBeGreaterThanOrEqual(35)
      expect(s.mag).toBeLessThanOrEqual(4)
      expect(isCloseDouble(s.hip)).toBe(false)
    }
  })
  it('leaves out the well-known close pairs', () => {
    for (const name of ['Castor', 'Mizar', 'Algieba']) expect(isCloseDouble(STARS.find((s) => s.name === name)!.hip), name).toBe(true)
    expect(isCloseDouble(STARS.find((s) => s.name === 'Vega')!.hip)).toBe(false)
  })
})

describe('star hop', () => {
  it('leads from a naked-eye star to the target in steps a finder can follow', () => {
    // M42 on a winter evening, and M13 in summer
    for (const [t, when] of [[{ name: 'M42', ra: 5.588, dec: -5.39 }, '2026-12-25T05:30:00Z'], [{ name: 'M13', ra: 16.695, dec: 36.46 }, '2026-07-01T05:00:00Z'], [{ name: 'M81', ra: 9.926, dec: 69.07 }, '2026-12-25T05:30:00Z']] as const) {
      const h = starHop(t, at(when), BOULDER)!
      expect(h, t.name).not.toBeNull()
      expect(h.start.mag!).toBeLessThanOrEqual(3.6)
      expect(h.hops.at(-1)!.to.name).toBe(t.name)
      h.hops.forEach((x, i) => {
        expect(x.deg).toBeLessThanOrEqual(9.01)
        if (i) expect(x.from.name).toBe(h.hops[i - 1].to.name)
      })
    }
  })
  it('gives nothing for a target below the horizon', () => {
    expect(starHop({ name: 'Crux', ra: 12.5, dec: -60 }, at('2026-12-25T05:30:00Z'), BOULDER)).toBeNull()
  })
  it('turns directions for the finder in use', () => {
    expect(wayText(45)).toBe('up and right')
    expect(wayText(seenAngle(45, 'inverted'))).toBe('down and left')
    expect(wayText(seenAngle(45, 'mirror'))).toBe('up and left')
    expect(fistsText(35)).toBe('about 3½ fists')
  })
})

describe('go or no-go', () => {
  const start = at('2026-12-25T01:00:00Z')
  const end = at('2026-12-25T11:00:00Z')
  const night = (f: (i: number) => Partial<HourCell>): HourCell[] => Array.from({ length: 10 }, (_, i) => ({ t: new Date(start.getTime() + i * 3600000), cloud: 5, seeing: 7, transparency: 7, dewSpread: 6, gust: 10, rain: 0, ...f(i) }))
  const call = (f: (i: number) => Partial<HourCell>) => goNoGo(night(f), { start, end }, (d) => d.toISOString().slice(11, 16))
  it('says go on a clear, calm, dry night', () => expect(call(() => ({}))).toMatchObject({ verdict: 'go', headline: 'Go: all night' }))
  it('says no-go under cloud, rain or strong gusts, and why', () => {
    expect(call(() => ({ cloud: 95 }))).toMatchObject({ verdict: 'no', detail: expect.stringMatching(/Clouds/) })
    expect(call(() => ({ gust: 60 }))).toMatchObject({ verdict: 'no', detail: expect.stringMatching(/37 mph/) })
    expect(call(() => ({ rain: 80, cloud: 90 }))).toMatchObject({ verdict: 'no', detail: expect.stringMatching(/Rain/) })
  })
  it('names the clear stretch, and warns of rain after it', () => {
    const c = call((i) => (i >= 6 ? { cloud: 90, rain: 55 } : {}))!
    expect(c).toMatchObject({ verdict: 'go', headline: 'Go: 01:00 to 07:00' })
    expect(c.detail).toMatch(/Rain is possible from 07:00 \(55%\)/)
  })
  it('is careful with a short gap or with gusts', () => {
    expect(call((i) => (i === 4 ? {} : { cloud: 90 }))!.verdict).toBe('maybe')
    expect(call(() => ({ gust: 33 }))!.verdict).toBe('maybe')
  })
  it('says maybe under half a sky of cloud, and names the cloud', () => {
    expect(call(() => ({ cloud: 58 }))).toMatchObject({ verdict: 'maybe', detail: expect.stringMatching(/58% cloud/) })
    expect(call(() => ({ cloud: 30 }))).toMatchObject({ verdict: 'go', detail: expect.stringMatching(/^About 30% cloud/) })
  })
  it('claims nothing about gusts or rain it has no numbers for', () => {
    const none = call(() => ({ gust: null, rain: null }))!
    expect(none.detail).toBe('Little cloud in the forecast. The forecast has no numbers for gusts or rain.')
    expect(call(() => ({ rain: null }))!.detail).toMatch(/no strong gusts in the forecast\. The forecast has no numbers for rain/)
  })
  it('does not judge a night it has no forecast for', () => {
    expect(call((i) => (i === 9 ? { cloud: null } : {}))).toBeNull()
    expect(goNoGo([], { start, end }, String)).toBeNull()
  })
})

describe('night companion', () => {
  const noon = at('2026-12-24T19:00:00Z')
  const window = nightWindow(noon, BOULDER)
  const slot = { name: 'M42', start: at('2026-12-25T04:00:00Z'), end: at('2026-12-25T08:00:00Z'), flip: at('2026-12-25T06:20:00Z') }
  const moon = { rise: at('2026-12-25T01:00:00Z'), set: null, illumination: 0.98 }
  const events = nightEvents({ noon, window, moon, slots: [slot], obs: BOULDER, imaging: true })
  it('runs in order from sunset to sunrise, with flats while the Sun is just down', () => {
    expect(events.map((e) => e.title)).toEqual(['Sunset', 'Evening sky flats', 'Fully dark', 'Moonrise', 'M42', 'Meridian flip: M42', 'Dawn begins', 'Morning sky flats', 'Sunrise'].sort((a, b) => events.findIndex((e) => e.title === a) - events.findIndex((e) => e.title === b)))
    expect(events[0].title).toBe('Sunset')
    expect(events.at(-1)!.title).toBe('Sunrise')
    for (let i = 1; i < events.length; i++) expect(events[i].t >= events[i - 1].t).toBe(true)
    for (const f of events.filter((e) => e.kind === 'flats')) expect(f.until!.getTime() - f.t.getTime()).toBeGreaterThan(15 * 60000)
  })
  it('knows what is on and what is next', () => {
    const { current, next } = whatNow(events, at('2026-12-25T05:00:00Z'))
    expect(current.map((e) => e.title)).toEqual(['M42'])
    expect(next!.kind).toBe('flip')
    expect(whatNow(events, at('2026-12-26T00:00:00Z'))).toEqual({ current: [], next: null })
  })
  it('leaves flats out for visual observers, and copes with no night at all', () => {
    expect(nightEvents({ noon, window, moon, slots: [], obs: BOULDER, imaging: false }).some((e) => e.kind === 'flats')).toBe(false)
    const tromso = makeObserver(69.65, 18.96)
    for (const n of ['2026-12-24T11:00:00Z', '2026-06-21T11:00:00Z']) expect(() => nightEvents({ noon: at(n), window: nightWindow(at(n), tromso), moon, slots: [], obs: tromso, imaging: true })).not.toThrow()
  })
  it('counts down in words', () => {
    expect(countdown(7500000)).toBe('2 h 05 min')
    expect(countdown(750000)).toBe('12 min 30 s')
    expect(countdown(-5)).toBe('0 min 00 s')
  })
})

describe('nights that never get dark', () => {
  const night = (lat: number, lon: number, noon: string) => {
    const o = makeObserver(lat, lon)
    return brightNight(nightWindow(at(noon), o), o)
  }
  it('tells the midnight sun and summer twilight from real darkness', () => {
    expect(night(69.65, 18.96, '2026-06-21T10:00:00Z')).toBe('sun')
    expect(night(59.44, 24.75, '2026-06-21T10:00:00Z')).toBe('twilight')
    expect(night(40.015, -105.27, '2026-06-21T18:00:00Z')).toBeNull()
    expect(night(69.65, 18.96, '2026-12-21T11:00:00Z')).toBeNull()
  })
})

it('never suggests focusing on a companion of the target itself', () => {
  const t = at('2026-04-15T04:00:00Z')
  const mizar = STARS.find((s) => s.hip === 65378)!
  expect(focusStars(mizar.ra, mizar.dec, t, BOULDER, 20).map((s) => s.hip)).not.toContain(65477)
})

it('suggests no focus star behind the visitor\'s own horizon', () => {
  const t = at('2026-04-15T04:00:00Z')
  const stars = focusStars(13.4, 55, t, BOULDER, 20)
  const wall = [[0, 60], [359, 60]] as [number, number][]
  expect(stars.some((s) => s.alt < 60)).toBe(true)
  expect(focusStars(13.4, 55, t, BOULDER, 20, wall).every((s) => s.alt > 60)).toBe(true)
})
