import { describe, expect, it, vi } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { cleanHorizon, fromBins, horizonAltitude, horizonBins, horizonFile, parseHorizonFile } from '@/lib/astronomy/horizon'
import { moonGlow, pace, skyBehind, toMag, toNl } from '@/lib/astronomy/sky-brightness'
import { bestStretch, nightPace } from '@/lib/astronomy/best-time'
import { bortleToSqm, skyDarknessAt, sqmToBortle } from '@/lib/sky-planner/sky-glow'
import { bodyAltAz, eqjToHorMatrix, fixedAltAz, makeObserver, nightWindow } from '@/lib/astronomy/ephemeris'
import { altitudeFnFor, clearFnFor, nightCurve } from '@/lib/astronomy/visibility'
import { planNight } from '@/lib/astronomy/night-plan'
import { CATALOGUES, loadNgcTargets, loadOpenNgc, numberIn, numbersOf, sharplessClass } from '@/lib/astronomy/openngc'
import { buildNgc, buildStatic, searchSky, withNames } from '@/lib/astronomy/sky-search'
import { DEEP_SKY, SOLAR_SYSTEM } from '@/lib/astronomy/catalog'
import { scoreTargets, type ScoredTarget } from '@/lib/astronomy/scoring'
import { computeOptics } from '@/lib/astronomy/optics'
import { matches, NO_FILTER, sortTargets, surfaceBrightness } from '@/lib/sky-planner/target-filter'
import { CONSTELLATION_FACTS } from '@/lib/astronomy/sky-index'
import type { Hardware, SkyVariables } from '@/lib/astronomy/types'
import { parseLayers, DEFAULT_LAYERS } from '@/lib/sky-planner/map-layers'

// The data files as the browser would fetch them.
vi.stubGlobal('fetch', async (url: string) => {
  const f = `public${url}`
  return existsSync(f) ? new Response(readFileSync(f)) : new Response(null, { status: 404 })
})

const obs = makeObserver(40.015, -105.27)
const window = nightWindow(new Date('2026-12-25T19:00:00Z'), obs)
const wall: [number, number][] = [[89, 0], [90, 50], [270, 50], [271, 0]] // the whole south is a wall

describe('my horizon', () => {
  it('joins the points with straight lines, through north too', () => {
    const h = cleanHorizon([[10, 20], [350, 10], [180, 40]])!
    expect(horizonAltitude(h, 0)).toBeCloseTo(15)
    expect(horizonAltitude(h, 360)).toBeCloseTo(15)
    expect(horizonAltitude(h, 95)).toBeCloseTo(30)
    expect(horizonAltitude(h, 180)).toBe(40)
    expect(horizonAltitude(null, 5)).toBe(0)
  })
  it('reads and writes horizon files', () => {
    const f = parseHorizonFile('# made by hand\r\n0 10\r\n90\t20\n180,5.5\n270 ; 12\n360 10\n')
    expect(f).toEqual({ ok: true, points: [[0, 10], [90, 20], [180, 5.5], [270, 12]] })
    const back = parseHorizonFile(horizonFile([[45, 30], [200, 8]]))
    expect(back.ok).toBe(true)
    if (back.ok) for (let az = 0; az < 360; az += 7) expect(horizonAltitude(back.points, az)).toBeCloseTo(horizonAltitude([[45, 30], [200, 8]], az), 0)
    expect(parseHorizonFile('hello\nworld').ok).toBe(false)
    expect(parseHorizonFile('').ok).toBe(false)
    const fine = parseHorizonFile(Array.from({ length: 3600 }, (_, i) => `${i / 10} ${i % 20}`).join('\n'))
    expect(fine.ok && fine.points.length <= 720 && fine.points.every((p) => p[1] <= 19)).toBe(true)
  })
  it('survives broken saved data', () => {
    expect(cleanHorizon('x')).toBeNull()
    expect(cleanHorizon([[1], ['a', 2], [NaN, 1]])).toBeNull()
    expect(cleanHorizon([[-10, 200], [370, -5]])).toEqual([[10, 0], [350, 90]])
    expect(fromBins(horizonBins(null, 120))).toBeNull()
  })
  it('takes blocked time out of the curve, the plan and the ranking', () => {
    const m42 = { id: 'M42', ra: 5.5881, dec: -5.391 }
    const free = nightCurve(altitudeFnFor(m42, obs)!, window, obs, 30)
    const cut = nightCurve(altitudeFnFor(m42, obs)!, window, obs, 30, 10, clearFnFor(m42, obs, wall))
    expect(free.windows.length).toBe(1)
    expect(cut.windows.length).toBe(0)
    expect(cut.points.some((p) => p.hidden)).toBe(true)
    const t = { uid: 'a', wantHours: null, ...m42 }
    const opts = { minAlt: 30, order: 'best' as const, changeoverMin: 10 }
    expect(planNight([t], window, obs, opts).order).toEqual(['a'])
    expect(planNight([t], window, obs, { ...opts, horizon: wall })).toMatchObject({ order: [], rows: [{ upHours: 0 }] })
  })
})

describe('sky brightness', () => {
  it('matches Krisciunas and Schaefer’s own example of moonlight', () => {
    // Their check case (section 4): V moonlight at 60° from the Moon, both near 45°: a few hundred nL at full Moon.
    const full = moonGlow({ moonAlt: 45, phase: 0, sep: 60, alt: 45 })
    expect(full).toBeGreaterThan(300)
    expect(full).toBeLessThan(3000)
    // Half Moon gives about a tenth of the light of a full one.
    expect(moonGlow({ moonAlt: 45, phase: 90, sep: 60, alt: 45 }) / full).toBeCloseTo(0.09, 1)
    expect(moonGlow({ moonAlt: -1, phase: 0, sep: 60, alt: 45 })).toBe(0)
    expect(toMag(toNl(21.6))).toBeCloseTo(21.6)
  })
  it('is the site’s own darkness straight up on a Moonless night, and worse any other way', () => {
    const m = { alt: 90, sunAlt: -40, moonAlt: -30, moonSep: 90, moonPhase: 0 }
    expect(skyBehind(m, 20.5)).toBeCloseTo(20.5, 2)
    expect(pace(m, 20.5)).toBeCloseTo(1, 2)
    expect(pace({ ...m, alt: 30 }, 20.5)).toBeLessThan(0.75)
    expect(pace({ ...m, moonAlt: 50, moonSep: 45 }, 21.8)).toBeLessThan(0.25)
    // A bright city hides much of the Moon's harm.
    expect(pace({ ...m, moonAlt: 50, moonSep: 45 }, 18)).toBeGreaterThan(pace({ ...m, moonAlt: 50, moonSep: 45 }, 21.8) * 2)
    expect(pace({ ...m, sunAlt: -8 }, 20.5)).toBeLessThan(0.05)
    expect(pace({ ...m, alt: -5 }, 20.5)).toBe(0)
  })
  it('finds the two best hours around the highest point', () => {
    const at = (d: Date) => fixedAltAz(5.5881, -5.391, eqjToHorMatrix(d, obs))
    // New Moon on 9 December 2026.
    const w = nightWindow(new Date('2026-12-09T19:00:00Z'), obs)
    const p = nightPace({ at, from: w.sunset!, to: w.sunrise!, obs, sqm: 20.5 })
    const b = bestStretch(p)!
    const top = p.reduce((x, y) => (y.alt > x.alt ? y : x))
    expect(b.to.getTime() - b.from.getTime()).toBe(2 * 3600000)
    expect(Math.abs((b.from.getTime() + b.to.getTime()) / 2 - top.t.getTime())).toBeLessThan(20 * 60000)
    expect(b.pace).toBeGreaterThan(0.6)
    // a gap in the clouds of an hour is named as that hour, not as two
    const from = b.from.getTime(), gap = p.map((x) => (x.t.getTime() < from || x.t.getTime() >= from + 3600000 ? { ...x, pace: 0 } : x))
    expect(bestStretch(gap)).toMatchObject({ from: b.from, to: new Date(from + 3600000) })
    expect(bestStretch(nightPace({ at: () => ({ alt: -10, az: 0 }), from: w.sunset!, to: w.sunrise!, obs, sqm: 20 }))).toBeNull()
  })
})

describe('light pollution map', () => {
  it('tells cities from deserts', async () => {
    const ny = (await skyDarknessAt(40.75, -73.98))!
    const cherry = (await skyDarknessAt(41.6628, -77.8236))! // Cherry Springs, a dark sky park
    const nevada = (await skyDarknessAt(38.9, -116.2))!
    expect(ny.bortle).toBeGreaterThanOrEqual(8)
    expect(cherry.bortle).toBeLessThanOrEqual(4)
    expect(nevada.bortle).toBeLessThanOrEqual(2)
    expect((await skyDarknessAt(59.437, 24.7536))!.bortle).toBeGreaterThanOrEqual(6) // Tallinn
  })
  it('has no seams between its files, wraps round the date line and stops at its edges', async () => {
    for (const [a, b] of [[[40, -105.0001], [40, -104.9999]], [[45.0001, 9], [44.9999, 9]], [[52, 179.9999], [52, -179.9999]]]) {
      const x = (await skyDarknessAt(a[0], a[1]))!
      const y = (await skyDarknessAt(b[0], b[1]))!
      expect(Math.abs(x.sqm - y.sqm)).toBeLessThanOrEqual(0.011)
    }
    expect(await skyDarknessAt(80, 0)).toBeNull()
    expect(await skyDarknessAt(-70, 0)).toBeNull()
  })
  it('keeps classes and readings in step', () => {
    for (let b = 1; b <= 9; b++) expect(sqmToBortle(bortleToSqm(b))).toBe(b)
  })
})

describe('more catalogues, filters and sorting', async () => {
  const list = await loadOpenNgc()
  const extra = await loadNgcTargets(DEEP_SKY.map((d) => d.id))
  const variables = { cloudinessLevel: 1, lightPollutionLevel: 5, seeingLevel: 7, transparencyLevel: 7, moonGlowLevel: 1, humidityHazeLevel: 2 } as SkyVariables
  const hardware = { mode: 'imaging', apertureMm: 80, focalLengthMm: 480, eyepieceFocalMm: 25, eyepieceAfovDeg: 52, pixelUm: 3.76, sensorWidthPx: 6248, sensorHeightPx: 4176, label: 'x' } as Hardware
  const at = new Date('2026-12-26T03:00:00Z')
  const ctx = { obs, window, viewingTime: at, moon: { ...bodyAltAz('Moon', at, obs), illumination: 0.9 }, bortle: 5, variables, hardware, optics: computeOptics(hardware, 7) }
  const all: ScoredTarget[] = [...scoreTargets(DEEP_SKY, SOLAR_SYSTEM, ctx), ...scoreTargets(extra, [], ctx)]
  const q = withNames(buildStatic(), buildNgc(list).also).concat(buildNgc(list).entries)

  it('has every Messier, Caldwell and Sharpless object, each once', () => {
    const of = (cat: (typeof CATALOGUES)[number]['id']) => new Set(all.map((t) => numberIn(t.id, cat)).filter(Boolean).map((x) => x!.replace(/\D*(\d+).*/, '$1')))
    expect(of('M').size).toBe(110)
    expect(of('C').size).toBe(109)
    expect(new Set(all.flatMap((t) => numbersOf(t.id)).filter((n) => /^Sh2-/.test(n))).size).toBe(313)
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length)
  })
  it('knows a constellation for everything, planets and Serpens included', () => {
    for (const t of all) expect(CONSTELLATION_FACTS.has(t.constellation!), `${t.id} ${t.constellation}`).toBe(true)
    expect(all.find((t) => t.id === 'jupiter')!.constellation).toBe('Leo')
    expect(CONSTELLATION_FACTS.get('Ser')!.name).toBe('Serpens')
  })
  it('finds nebulae by any of their numbers', () => {
    const first = (s: string) => searchSky(q, s)[0]?.name
    expect(first('sh2-101')).toBe(first('sharpless 101'))
    expect(searchSky(q, 'sh2-281')[0].id).toBe('M42')
    expect([sharplessClass('M42'), sharplessClass(searchSky(q, 'ngc 7000')[0].id), sharplessClass('M31')]).toEqual([3, 2, null])
    expect(searchSky(q, 'm73')[0].id).toBe('ngc:NGC 6994')
    expect(searchSky(q, 'c20')[0].name).toMatch(/North America/)
    expect(searchSky(q, 'barnard 33')[0].name).toMatch(/Horsehead/)
    expect(searchSky(q, 'ldn 1622')[0].id).toBe('ngc:LDN 1622')
    expect(searchSky(q, 'vdb 152')[0].id).toBe('ngc:vdB 152')
  })
  it('filters', () => {
    const f = { w: 2.8, h: 1.9, circular: false }
    const pick = (p: Partial<typeof NO_FILTER>) => all.filter((t) => matches(t, { ...NO_FILTER, ...p }, f))
    expect(pick({})).toHaveLength(all.length)
    expect(pick({ con: 'Leo' }).some((t) => t.id === 'jupiter')).toBe(true)
    expect(pick({ con: 'Ori' }).every((t) => t.constellation === 'Ori')).toBe(true)
    expect(pick({ size: 'xl' }).map((t) => t.id)).toContain('M31')
    expect(pick({ fit: 'mosaic' }).map((t) => t.id)).toContain('M31')
    expect(pick({ fit: 'fills' }).map((t) => t.id)).toContain('M42')
    expect(pick({ moon: 60 }).every((t) => t.moonSepDeg >= 60 && t.type !== 'moon')).toBe(true)
    expect(pick({ hours: 4 }).every((t) => t.hoursUp >= 4)).toBe(true)
    expect(surfaceBrightness(all.find((t) => t.id === 'M31')!)).toBeCloseTo(22.2, 0)
  })
  it('sorts, unknown values last', () => {
    const mags = sortTargets(all, 'mag')
    expect(mags[0].id).toBe('moon')
    expect(mags.at(-1)!.magKnown).toBe(false)
    const sizes = sortTargets(all, 'size').filter((t) => t.sizeKnown !== false).map((t) => t.sizeArcmin[0])
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a))
  })
  it('remembers map layers safely', () => {
    expect(parseLayers({ borders: true, figures: 'no', x: 1 })).toEqual({ ...DEFAULT_LAYERS, borders: true })
    expect(parseLayers(null)).toEqual(DEFAULT_LAYERS)
  })
})
