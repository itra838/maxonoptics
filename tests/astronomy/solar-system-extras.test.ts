import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as sat from 'satellite.js'
import jpl from './fixtures/jpl-small-bodies.json'
import shells from '@/data/astronomy/satellite-shells.json'
import saved from '@/data/astronomy/small-bodies.json'
import { bodyId, placeForNight } from '@/lib/astronomy/bodies-tonight'
import { ninaCsv, sharpcapCatalogue } from '@/lib/sky-planner/export-plan'
import { cleanTarget } from '@/lib/sky-planner/target-list'
import { diskMosaic } from '@/lib/astronomy/disk-mosaic'
import { eqjToHorMatrix, makeObserver, nightWindow } from '@/lib/astronomy/ephemeris'
import { clearAbove, colorBlur, fmtBytes, videoPlan } from '@/lib/astronomy/planet-video'
import { ofDate } from '@/lib/astronomy/polar-align'
import { brightCrossings, crossingsPerHour, lookAt, meanWidth, parseOrbits, satelliteName, satelliteNow, satelliteStory, heightText, trailChance, type Shell } from '@/lib/astronomy/satellites'
import { inPlane, parseAsteroids, parseComets, smallBodyAt, type SmallBody } from '@/lib/astronomy/small-bodies'
import { loadSatellites } from '@/lib/astronomy/satellites'
import { smallVisitors, sunVisitor } from '@/lib/astronomy/visitors'
import { nextSolarEclipse, sunDay, sunDiameterArcsec } from '@/lib/astronomy/sun-day'

const OBS = makeObserver(40, -105)
const sexa = (s: string) => {
  const [a, b, c] = s.replace(/["']/g, ' ').split(/[: ]+/).filter(Boolean).map((x) => Math.abs(Number(x)))
  return (s.startsWith('-') ? -1 : 1) * (a + b / 60 + c / 3600)
}

describe('comets and asteroids', () => {
  it('stand where JPL has them, within an arcminute, and as bright', () => {
    // JPL gives apparent positions in the middle of the night, about 06:53 UTC here.
    const t = new Date('2026-12-25T06:53:00Z')
    expect(jpl.seen.length).toBeGreaterThan(12)
    for (const [name, ra, dec, mag, sun, earth] of jpl.seen as [string, string, string, number, number, number][]) {
      const b = (jpl.bodies as SmallBody[]).find((x) => name.startsWith(x.name))!
      const p = smallBodyAt(b, t, OBS)
      const q = ofDate(p.ra, p.dec, t)
      expect(Math.abs(q.ra - sexa(ra)) * 900 * Math.cos((q.dec * Math.PI) / 180), name).toBeLessThan(1)
      expect(Math.abs(q.dec - sexa(dec)) * 60, name).toBeLessThan(1)
      expect(Math.abs(p.mag - mag), name).toBeLessThan(0.1)
      expect(Math.abs(p.sun - sun) + Math.abs(p.earth - earth), name).toBeLessThan(0.02)
    }
  })
  it('follow ellipses, parabolas and hyperbolas without a jump between them', () => {
    const at = (e: number) => inPlane(e, 0.8, 120)
    for (const e of [0.99999, 1.00001]) for (const k of [0, 1]) expect(at(e)[k]).toBeCloseTo(at(1)[k], 3)
    // A whole period later it is back; a circle keeps its distance.
    const period = (2 * Math.PI * 2 ** 1.5) / 0.01720209895
    expect(inPlane(0.5, 1, 50 + period)[0]).toBeCloseTo(inPlane(0.5, 1, 50)[0], 6)
    expect(Math.hypot(...inPlane(0, 1.7, 333))).toBeCloseTo(1.7, 6)
    // Mirror images before and after, and still sound far out.
    expect(inPlane(1.3, 1, -200)[1]).toBeCloseTo(-inPlane(1.3, 1, 200)[1], 8)
    expect(Number.isFinite(inPlane(1.2, 0.01, 4000)[0])).toBe(true)
  })
  it('reads JPL answers, skips incomplete rows and refuses other shapes', () => {
    const fields = ['full_name', 'e', 'q', 'i', 'om', 'w', 'tp', 'M1', 'K1']
    const row = [' C/2026 A2 (Bok)', '.9977', '1.938', '82.3', '206.6', '155.9', '2461396.85', '9.4', '11.5']
    expect(parseComets({ fields, data: [row, [...row.slice(0, 7), null, null], [...row.slice(0, 2), null, ...row.slice(3)]] })).toHaveLength(1)
    expect(() => parseComets({ message: 'busy' })).toThrow()
    expect(() => parseAsteroids({ fields, data: [] })).toThrow()
  })
  it('has a saved copy to fall back on', () => {
    expect(saved.bodies.some((b) => b.name === '4 Vesta')).toBe(true)
    expect(saved.bodies.filter((b) => b.kind === 'comet').length).toBeGreaterThan(10)
  })
  it('are saved by name and placed again for every night, also from a link', () => {
    const ceres = saved.bodies.find((b) => b.name === '1 Ceres') as SmallBody
    const stored = cleanTarget({ uid: 'a', id: bodyId(ceres), name: '1 Ceres', ra: 5, dec: 5, pa: 0 })!
    expect(stored).toMatchObject({ ra: null, dec: null })
    const on = (iso: string, label: string) => placeForNight([stored], [ceres], nightWindow(new Date(iso), OBS), OBS, label)[0]
    const now = on('2026-12-25T19:00:00Z', 'Fri, Dec 25')
    const later = on('2027-02-25T19:00:00Z', 'Thu, Feb 25')
    expect(Math.hypot((later.ra! - now.ra!) * 15, later.dec! - now.dec!)).toBeGreaterThan(5)
    expect(sharpcapCatalogue([later])).toContain('1 Ceres (Thu Feb 25)')
    expect(ninaCsv([later])).toContain('1 Ceres (Thu Feb 25)')
    // Without its orbit it has no position, so it stays out of the files instead of pointing at empty sky.
    expect(ninaCsv(placeForNight([stored], null, nightWindow(new Date(), OBS), OBS, ''))).not.toContain('Ceres')
  })
})

describe('satellites', () => {
  const orbits = parseOrbits(readFileSync(new URL('./fixtures/celestrak-sample.csv', import.meta.url), 'utf8'))
  const lib = 'json2satrec' in sat ? sat : (sat as unknown as { default: typeof sat }).default
  it('finds a satellite sent straight through the target', async () => {
    let checked = 0
    for (const o of orbits) {
      const rec = lib.json2satrec(o as never)
      for (let m = 0; m < 24 * 60 && checked < 6; m += 3) {
        const t = new Date(Date.UTC(2026, 11, 25, 0, m))
        const p = lookAt(lib, rec, t, OBS)
        if (!p || !p.lit || p.alt < 25) continue
        const h = eqjToHorMatrix(t, OBS).rot
        const [a, z] = [(p.alt * Math.PI) / 180, (p.az * Math.PI) / 180]
        const v = [Math.cos(a) * Math.cos(z), -Math.cos(a) * Math.sin(z), Math.sin(a)]
        const e = [0, 1, 2].map((i) => h[i][0] * v[0] + h[i][1] * v[1] + h[i][2] * v[2])
        const target = { ra: ((Math.atan2(e[1], e[0]) * 12) / Math.PI + 24) % 24, dec: (Math.asin(e[2]) * 180) / Math.PI }
        const found = await brightCrossings(orbits, target, new Date(t.getTime() - 1200000), new Date(t.getTime() + 1200000), OBS, 0.5)
        expect(found.some((c) => c.norad === o.NORAD_CAT_ID && c.inFrame && Math.abs(c.t.getTime() - t.getTime()) < 1500), `${o.OBJECT_NAME} ${t.toISOString()}`).toBe(true)
        checked++
        m += 200
      }
    }
    expect(checked).toBeGreaterThan(2)
  })
  it('expects trails at dusk and none deep in the Earth’s shadow', () => {
    const s = shells.shells as unknown as Shell[]
    const dusk = crossingsPerHour(s, { alt: 60, az: 180 }, { alt: -12, az: 250 }, 40, 1)
    expect(dusk).toBeGreaterThan(1)
    expect(dusk).toBeLessThan(40)
    expect(crossingsPerHour(s, { alt: 60, az: 180 }, { alt: -70, az: 0 }, 40, 1)).toBeLessThan(0.5)
    expect(crossingsPerHour(s, { alt: -5, az: 180 }, { alt: -12, az: 250 }, 40, 1)).toBe(0)
    for (const lat of [-90, -40, 0, 53, 70, 90]) expect(Number.isFinite(crossingsPerHour(s, { alt: 90, az: 0 }, { alt: -8, az: 90 }, lat, 1))).toBe(true)
    // Twice the frame, twice the trails.
    expect(crossingsPerHour(s, { alt: 60, az: 180 }, { alt: -12, az: 250 }, 40, 2)).toBeCloseTo(dusk * 2, 6)
  })
  it('turns a rate into a chance per exposure', () => {
    expect(trailChance(12, 300)).toBeCloseTo(1 - Math.exp(-1), 6)
    expect(trailChance(0, 300)).toBe(0)
    expect(meanWidth({ w: 1, h: 1, circular: true })).toBe(1)
    expect(meanWidth({ w: 1, h: 1, circular: false })).toBeCloseTo(4 / Math.PI, 6)
  })
  it('tells a tapped satellite’s position and when it sets or fades', async () => {
    const ends = new Set<string>()
    for (const o of orbits) {
      const rec = lib.json2satrec(o as never)
      for (let m = 0; m < 24 * 60; m += 4) {
        const t = new Date(Date.UTC(2026, 11, 25, 0, m))
        const p = lookAt(lib, rec, t, OBS)
        if (!p) continue
        const s = (await satelliteNow(o, t, OBS))!
        expect(s.state).toBe(p.alt <= 0 ? 'down' : p.lit ? 'visible' : 'shadow')
        if (s.state !== 'visible' || !s.ends) continue
        ends.add(s.ends.how)
        const before = lookAt(lib, rec, new Date(s.ends.t.getTime() - 1500), OBS)!
        const after = lookAt(lib, rec, new Date(s.ends.t.getTime() + 1500), OBS)!
        expect(before.lit && before.alt > 0).toBe(true)
        expect(s.ends.how === 'sets' ? after.alt < 0 : !after.lit).toBe(true)
        // A wall 80° high all around ends the view sooner, or hides it.
        const walled = (await satelliteNow(o, t, OBS, [[0, 80], [180, 80]]))!
        expect(walled.state === 'down' ? s.alt <= 80 : walled.ends!.t <= s.ends.t).toBe(true)
      }
    }
    expect(ends).toEqual(new Set(['sets', 'shadow']))
    // One number for a nearly round orbit, two for a stretched one.
    const height = async (norad: string) => heightText((await satelliteNow(orbits.find((o) => o.NORAD_CAT_ID === norad)!, new Date('2026-12-25T01:18Z'), OBS))!)
    expect(await height('20262')).toMatch(/^Between 5[01]0 and 2,4[234]0 km up$/)
    expect(await height('19650')).toMatch(/^About 8[45]0 km up$/)
    expect(satelliteStory({ OBJECT_NAME: 'SL-14 R/B', OBJECT_ID: '1982-055B' })).toBe('The empty upper stage of a rocket launched in 1982, left in orbit.')
  })
  it('names them in plain words and refuses an error page', () => {
    expect(satelliteName('SL-16 R/B')).toBe('Rocket stage (SL-16)')
    expect(satelliteName('ISS (ZARYA)')).toBe('International Space Station')
    expect(() => parseOrbits('<html>busy</html>')).toThrow()
  })
})

describe('the Sun by day', () => {
  it('knows its size, hours and highest point', () => {
    const d = sunDay(new Date('2026-06-21T06:00:00Z'), OBS)!
    expect(d.noonAlt).toBeCloseTo(73.4, 0)
    expect(d.low).toBe(false)
    expect(d.best!.from > d.sunrise!).toBe(true)
    expect(d.best!.to <= d.noon).toBe(true)
    expect(sunDiameterArcsec(new Date('2026-01-03T18:00:00Z'), OBS) / 60).toBeCloseTo(32.5, 1)
    expect(sunDiameterArcsec(new Date('2026-07-06T18:00:00Z'), OBS) / 60).toBeCloseTo(31.5, 1)
  })
  it('copes with a low winter Sun, polar night and midnight Sun', () => {
    expect(sunDay(new Date('2026-12-25T06:00:00Z'), makeObserver(59.4, 24.7))).toMatchObject({ low: true })
    const north = makeObserver(69.65, 18.96)
    expect(sunDay(new Date('2026-12-25T06:00:00Z'), north)).toBeNull()
    expect(sunDay(new Date('2026-06-21T06:00:00Z'), north)!.best).not.toBeNull()
    expect(sunDay(new Date('2026-12-25T18:00:00Z'), OBS)!.sunrise! < new Date('2026-12-25T18:00:00Z')).toBe(true)
  })
  it('finds the 2027 eclipse from Spain', () => {
    const e = nextSolarEclipse(new Date('2027-03-01T00:00:00Z'), makeObserver(36.01, -5.6))!
    expect(e.kind).toBe('total')
    expect(e.peak.toISOString().slice(0, 10)).toBe('2027-08-02')
  })
})

describe('whole-disk mosaics', () => {
  it('need one picture when it fits', () => expect(diskMosaic(0.53, 1.5, 1, 0.2).panels).toHaveLength(1))
  it('leave no gap over the disk, and skip empty corners', () => {
    for (const [w, h, o] of [[0.2, 0.13, 0.2], [0.11, 0.11, 0.1], [0.3, 0.08, 0.3]]) {
      const m = diskMosaic(0.53, w, h, o)
      for (let r = 0; r <= 0.265; r += 0.01)
        for (let a = 0; a < 6.28; a += 0.1) {
          const [x, y] = [r * Math.cos(a), r * Math.sin(a)]
          expect(m.panels.some((p) => Math.abs(p.x - x) <= w / 2 && Math.abs(p.y - y) <= h / 2)).toBe(true)
        }
      // Neighbours share at least the overlap asked for.
      const row = m.panels.filter((p) => p.row === Math.ceil(m.rows / 2))
      if (row.length > 1) expect(row[1].x - row[0].x).toBeLessThanOrEqual(w * (1 - o) + 1e-9)
    }
    const many = diskMosaic(0.53, 0.05, 0.05, 0.1)
    expect(many.panels.length).toBeLessThan(many.cols * many.rows)
  })
})

describe('planet colors and video', () => {
  it('smear more when low, and stop mattering higher up', () => {
    const low = colorBlur(20, 200)!
    const high = colorBlur(70, 200)!
    expect(low.arcsec).toBeGreaterThan(high.arcsec * 5)
    expect(low.level).toBe('strong')
    expect(colorBlur(2, 200)).toBeNull()
    expect(colorBlur(clearAbove(200), 200)!.level).toBe('none')
    expect(clearAbove(60)).toBeLessThan(clearAbove(300))
  })
  it('size the clip by the spin, and the file by its pixels', () => {
    const p = videoPlan({ body: 'Jupiter', spinLimitSec: 98, width: 640, height: 480, fps: 100, bytesPerPixel: 1 })
    expect(p).toMatchObject({ clipSec: 95, limit: 'spin', frames: 9500, clipBytes: 640 * 480 * 9500, maxExposureMs: 10 })
    expect(videoPlan({ body: 'Venus', spinLimitSec: null, width: 640, height: 480, fps: 30, bytesPerPixel: 2 })).toMatchObject({ clipSec: 180, limit: 'habit', clipBytes: 640 * 480 * 2 * 5400 })
    expect(fmtBytes(2.918e9)).toBe('2.9 GB')
  })
})

describe('visitors on the sky map', () => {
  const t = new Date('2026-12-25T01:30:00Z')
  it('are only those up and within reach, brightest first', () => {
    const bodies = saved.bodies as SmallBody[]
    const v = smallVisitors(bodies, t, OBS, 11)
    expect(v.length).toBeGreaterThan(0)
    expect(v.every((x) => x.alt > -1 && x.mag! <= 11)).toBe(true)
    expect(v.map((x) => x.mag)).toEqual([...v.map((x) => x.mag)].sort((a, b) => a! - b!))
    expect(smallVisitors(bodies, t, OBS, -5)).toHaveLength(0)
  })
  it('place the Sun below the horizon at night', () => expect(sunVisitor(t, OBS).alt).toBeLessThan(-18))
  it('show satellites only while the Sun lights them', async () => {
    const csv = readFileSync(new URL('./fixtures/celestrak-sample.csv', import.meta.url), 'utf8')
    const orbits = parseOrbits(csv)
    const find = await loadSatellites(orbits)
    const epoch = Date.parse(orbits[0].EPOCH + 'Z')
    let seen = 0
    for (let m = 0; m < 1440; m += 4)
      for (const s of find(new Date(epoch + m * 60000), OBS)) {
        seen++
        expect(s.alt).toBeGreaterThanOrEqual(5)
        expect(s.path!.length).toBeGreaterThan(0)
      }
    expect(seen).toBeGreaterThan(0)
  })
})
