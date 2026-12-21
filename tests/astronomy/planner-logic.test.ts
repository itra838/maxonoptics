import { describe, expect, it } from 'vitest'
import { DEEP_SKY, SOLAR_SYSTEM } from '@/lib/astronomy/catalog'
import { makeObserver, nightWindow } from '@/lib/astronomy/ephemeris'
import { evaluateGearRules } from '@/lib/astronomy/gear-rules'
import { computeOptics } from '@/lib/astronomy/optics'
import { scoreTargets } from '@/lib/astronomy/scoring'
import { bortleToLevel, deriveSkyVariables, dewRisk, levelToBortle } from '@/lib/astronomy/sky-variables'
import { eveningNoon } from '@/lib/astronomy/time'
import type { Hardware } from '@/lib/astronomy/types'
import { parseOpenMeteo, parseSevenTimer } from '@/lib/astronomy/weather'
import { hardwareFromDraft, DEFAULT_DRAFT } from '@/lib/sky-planner/hardware'

const visual: Hardware = hardwareFromDraft(DEFAULT_DRAFT)
const imaging: Hardware = hardwareFromDraft({ ...DEFAULT_DRAFT, kind: 'imaging', telescopeId: 'frac-72', cameraId: 'osc-533' })

describe('weather parsers', () => {
  it('parses 7Timer ASTRO with UTC init + timepoint', () => {
    const r = parseSevenTimer({ init: '2026122106', dataseries: [{ timepoint: 3, cloudcover: 2, seeing: 3, transparency: 4, lifted_index: 6 }, { timepoint: 6, cloudcover: -9999, seeing: 3, transparency: 3 }] })
    expect(r).toHaveLength(1)
    expect(new Date(r[0].t).toISOString()).toBe('2026-12-21T09:00:00.000Z')
    expect(r[0]).toMatchObject({ cloudClass: 2, seeingClass: 3, transparencyClass: 4 })
  })
  it('parses Open-Meteo unixtime hourly', () => {
    const r = parseOpenMeteo({ timezone: 'America/Denver', hourly: { time: [1798000000], cloud_cover: [40], relative_humidity_2m: [70], temperature_2m: [2], dew_point_2m: [-1], wind_speed_10m: [9], visibility: [20000] } })
    expect(r.timezone).toBe('America/Denver')
    expect(r.hourly[0]).toMatchObject({ t: 1798000000000, cloudCover: 40, dewPoint: -1 })
  })
  it('rejects garbage', () => {
    expect(() => parseSevenTimer({})).toThrow()
    expect(() => parseOpenMeteo({ hourly: {} })).toThrow()
  })
})

describe('sky variables', () => {
  it('maps every variable into 1–10', () => {
    const v = deriveSkyVariables({ weather: { t: 0, cloudCover: 100, humidity: 99, temperature: 1, dewPoint: 1, windKph: 0, visibilityM: 500 }, astro: { t: 0, cloudClass: 9, seeingClass: 8, transparencyClass: 8, liftedIndex: 0 } }, { alt: 60, illumination: 1 }, 9)
    for (const x of Object.values(v)) {
      expect(x).toBeGreaterThanOrEqual(1)
      expect(x).toBeLessThanOrEqual(10)
    }
    expect(v.cloudinessLevel).toBe(10)
    expect(v.seeingLevel).toBe(1)
    expect(v.moonGlowLevel).toBe(10)
    expect(v.lightPollutionLevel).toBe(10)
  })
  it('round-trips Bortle', () => {
    for (let b = 1; b <= 9; b++) expect(levelToBortle(bortleToLevel(b))).toBe(b)
  })
  it('flags dew at ≤ 3 °C spread', () => {
    expect(dewRisk({ t: 0, cloudCover: 0, humidity: 90, temperature: 5, dewPoint: 2.5, windKph: 0, visibilityM: null }).risk).toBe('high')
  })
})

describe('optics', () => {
  it('computes eyepiece view for an 8-inch f/5.9 with a 25 mm', () => {
    const o = computeOptics(visual, 5)
    if (o.kind !== 'visual') throw new Error('expected visual')
    expect(o.magnification).toBeCloseTo(48, 0)
    expect(o.exitPupilMm).toBeCloseTo(4.23, 1)
    expect(o.dawesArcsec).toBeCloseTo(0.57, 2)
  })
  it('computes image scale for 72 mm f/6 + 3.76 µm', () => {
    const o = computeOptics(imaging, 5)
    if (o.kind !== 'imaging') throw new Error('expected imaging')
    expect(o.scaleArcsecPerPx).toBeCloseTo(1.8, 1)
    expect(o.fovWidthDeg).toBeCloseTo(1.5, 1)
  })
})

describe('gear rules', () => {
  const base = { bortle: 3, moonIllumination: 0.1, moonUp: false, dewSpread: 8, hardware: imaging, optics: computeOptics(imaging, 5), targetType: 'galaxy' as const }
  it('recommends dual-band + drawer for an emission target under Bortle ≥ 6', () => {
    const hits = evaluateGearRules({ ...base, bortle: 7, targetType: 'emission' })
    expect(hits.find((h) => h.id === 'light-pollution-narrowband')?.tags).toEqual(['dual-band', 'filter-drawer'])
  })
  it('stays quiet for a galaxy under dark skies', () => {
    expect(evaluateGearRules(base).map((h) => h.id)).not.toContain('light-pollution-narrowband')
  })
  it('handles bright Moon, dew and sampling', () => {
    const ids = evaluateGearRules({ ...base, moonIllumination: 0.8, moonUp: true, dewSpread: 2, optics: computeOptics(hardwareFromDraft({ ...DEFAULT_DRAFT, kind: 'imaging', telescopeId: 'sct-279', cameraId: 'osc-585' }), 5) }).map((h) => h.id)
    expect(ids).toEqual(expect.arrayContaining(['bright-moon', 'dew', 'sampling']))
  })
})

describe('target scoring', () => {
  const obs = makeObserver(40.05, -105.21)
  const window = nightWindow(eveningNoon(new Date('2026-12-21T20:00:00Z'), 'America/Denver'), obs)
  const ctx = {
    obs,
    window,
    viewingTime: new Date('2026-12-22T03:00:00Z'),
    moon: { alt: -20, az: 0, illumination: 0 },
    bortle: 4,
    variables: { cloudinessLevel: 1, lightPollutionLevel: 4, seeingLevel: 6, transparencyLevel: 7, moonGlowLevel: 1, humidityHazeLevel: 2 },
    hardware: visual,
    optics: computeOptics(visual, 6),
  }
  const ranked = scoreTargets(DEEP_SKY, SOLAR_SYSTEM, ctx)
  it('is deterministic and bounded', () => {
    expect(scoreTargets(DEEP_SKY, SOLAR_SYSTEM, ctx).map((t) => t.id)).toEqual(ranked.map((t) => t.id))
    for (const t of ranked) expect(t.score).toBeGreaterThanOrEqual(0)
  })
  it('ranks a high winter showpiece above a summer object that has set', () => {
    const idx = (id: string) => ranked.findIndex((t) => t.id === id)
    expect(idx('M42')).toBeLessThan(idx('M8'))
    expect(ranked.find((t) => t.id === 'M8')!.altNow).toBeLessThan(0)
  })
})
