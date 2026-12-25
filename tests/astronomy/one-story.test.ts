// The parts of Sky Explorer have to tell one story: what the ranking, the card, the Photos step, the list and
// the telescope page say about the same target must agree. Each case here once went wrong for a visitor.
import { describe, expect, it } from 'vitest'
import { DEEP_SKY } from '@/lib/astronomy/catalog'
import { makeObserver, nightWindow, sunAltitude } from '@/lib/astronomy/ephemeris'
import { coreShots, photoTime, typicalCamera } from '@/lib/astronomy/exposure'
import { defaultFrame, frameOptions } from '@/lib/astronomy/framing'
import { eyeNote, imagingDifficulty } from '@/lib/astronomy/insights'
import { planNight, type NightTarget } from '@/lib/astronomy/night-plan'
import { computeOptics } from '@/lib/astronomy/optics'
import { eyeShows } from '@/lib/astronomy/reach'
import { bestOf, POINTS } from '@/lib/astronomy/scoring'
import type { Hardware } from '@/lib/astronomy/types'
import { wikiTitlesFor } from '@/lib/astronomy/wiki'
import { gearKind } from '@/lib/sky-planner/gear-kind'
import { DEFAULT_DRAFT, hardwareFromDraft } from '@/lib/sky-planner/hardware'
import { cloudyFrom, planList, roomTonight } from '@/lib/sky-planner/plan-list'
import { VIDEO } from '@/lib/sky-planner/session'
import { buildSkyModel } from '@/lib/sky-planner/sky-model'
import { DEFAULT_SETTINGS, type SavedTarget } from '@/lib/sky-planner/target-list'

const gear = (d: object) => hardwareFromDraft({ ...DEFAULT_DRAFT, ...d } as Parameters<typeof hardwareFromDraft>[0])
const refractor = gear({ kind: 'imaging', telescopeId: 'frac-80', cameraId: 'osc-apsc' })
const planetary = gear({ kind: 'imaging', telescopeId: 'sct-203', cameraId: 'planetary-2um' })
const smart = gear({ kind: 'imaging', telescopeId: 'smart-50' })
const dob = gear({ kind: 'visual', telescopeId: 'dob-203' })
const eyes = gear({ kind: 'none' })
const deep = (id: string) => {
  const t = DEEP_SKY.find((x) => x.id === id)
  if (!t) throw new Error(`no ${id} in the showpieces`)
  return { ...t, sizeArcmin: t.size }
}

const denver = makeObserver(39.74, -104.99)
const night = nightWindow(new Date('2026-12-25T19:00:00Z'), denver)
const opts = { minAlt: 30, order: 'best' as const, changeoverMin: 10 }
const M42: NightTarget = { uid: 'm42', id: 'M42', ra: 5.5881, dec: -5.391, wantHours: null }
const span = (r: { start: Date | null; end: Date | null }) => (r.end!.getTime() - r.start!.getTime()) / 3600000

describe('the plan and the forecast', () => {
  it('leaves cloudy hours out', () => {
    const clears = new Date('2026-12-26T05:00:00Z')
    const p = planNight([M42], night, denver, { ...opts, cloudy: (t) => t < clears })
    expect(p.clouds).toBe('avoided')
    expect(p.rows[0].start!.getTime()).toBeGreaterThanOrEqual(clears.getTime())
  })
  it('still plans a night that is clouded over, and says so', () => {
    const p = planNight([M42], night, denver, { ...opts, cloudy: () => true })
    expect(p.clouds).toBe('all')
    expect(p.order).toEqual(['m42'])
    expect(p.cloudy.every(Boolean)).toBe(true)
  })
  it('says nothing about nights beyond the forecast', () => {
    expect(cloudyFrom([], night)).toBeNull()
  })
  it('says why a target gets no time', () => {
    const why = (t: Partial<NightTarget>, more = {}) => planNight([{ ...M42, ...t }], night, denver, { ...opts, ...more }).rows[0].why
    expect(why({})).toBeNull()
    expect(why({ dec: -70 })).toBe('never')
    expect(why({ dec: -35 })).toBe('low')
    const top = planNight([M42], night, denver, opts).rows[0].peak!.alt
    expect(why({}, { minAlt: top - 0.005 })).toBe('short')
  })
})

describe('the plan and the Moon', () => {
  // Dec 26, 2026 from Arizona: dark until the Moon gets up, a little after nightfall.
  const portal = makeObserver(31.91, -109.14)
  const w = nightWindow(new Date('2026-12-27T19:00:00Z'), portal)
  const M31: NightTarget = { uid: 'm31', id: 'M31', ra: 0.7123, dec: 41.269, wantHours: 1 }
  const TAU: NightTarget = { uid: 't', id: 'ngc:NGC 1514', ra: 4.15, dec: 30.78, wantHours: 1 }
  it('takes the dark hours before the Moon, unless only narrow filters are planned', () => {
    const start = (t: NightTarget) => planNight([t], w, portal, { ...opts, sqm: 21.9 }).rows[0].start!.getTime()
    expect(start(TAU)).toBeLessThan(start({ ...TAU, narrow: true }))
    expect(planNight([M31], w, portal, { ...opts, sqm: 21.9 }).rows[0].start!.getTime() - w.darkStart.getTime()).toBeLessThan(30 * 60000)
  })
})

describe('the plan and the mount', () => {
  it('keeps a short run off the meridian flip, and a long one goes over it', () => {
    const short = planNight([{ ...M42, wantHours: 1 }], night, denver, { ...opts, flips: true }).rows[0]
    expect(short.flip).toBe(false)
    expect(span(short)).toBeCloseTo(1, 1)
    expect(planNight([{ ...M42, wantHours: 4 }], night, denver, { ...opts, flips: true }).rows[0].flip).toBe(true)
  })
  it('never reports a flip on a mount that has none', () => {
    expect(planNight([{ ...M42, wantHours: 4 }], night, denver, { ...opts, flips: false }).rows[0].flip).toBe(false)
  })
  it('needs polar alignment, focusing and darks only where they exist', () => {
    expect(gearKind(refractor)).toMatchObject({ camera: true, equatorial: true, planetary: false })
    expect(gearKind(planetary).planetary).toBe(true)
    expect(gearKind(smart)).toMatchObject({ smart: true, equatorial: false })
    expect(gearKind(dob)).toMatchObject({ camera: false, equatorial: false })
    expect(gearKind(eyes)).toMatchObject({ eyes: true, camera: false, equatorial: false })
  })
})

describe('the Moon and planets', () => {
  it('don’t wait for full darkness', () => {
    const p = planNight([{ uid: 's', id: 'saturn', ra: null, dec: null, wantHours: null, capHours: 1 }], night, denver, opts)
    expect(span(p.rows[0])).toBeLessThanOrEqual(1.01)
    // In Miami in February Saturn is already sinking when the sky gets fully dark.
    const miami = makeObserver(25.78, -80.2)
    const feb = nightWindow(new Date('2027-02-10T18:00:00Z'), miami)
    const s = planNight([{ uid: 's', id: 'saturn', ra: null, dec: null, wantHours: null, capHours: 1 }], feb, miami, opts).rows[0]
    expect(s.start!.getTime()).toBeLessThan(feb.darkStart.getTime())
    expect(sunAltitude(s.start!, miami)).toBeLessThanOrEqual(-6)
  })
  it('get room for their videos in the list', () => {
    const t = { ...saved('jupiter'), shots: [{ filter: VIDEO, sec: 60, count: 5 }] }
    const row = planList([t], DEFAULT_SETTINGS, { window: night, obs: denver, cloudy: null, flips: true, sqm: 18 }).rows[0]
    expect(row.start).not.toBeNull()
    expect(span(row)).toBeLessThanOrEqual(1.01)
  })
})

function saved(id: string): SavedTarget {
  const t = DEEP_SKY.find((x) => x.id === id)
  return { uid: id, id, name: id, type: t?.type ?? null, ra: t?.ra ?? null, dec: t?.dec ?? null, mag: t?.mag ?? null, size: null, pa: 0, frame: null, mosaic: null, shots: [], note: '' }
}

describe('Photos and My list', () => {
  it('count the rest of the list when they say how much room tonight has', () => {
    const around = { window: night, obs: denver, cloudy: null, flips: true, sqm: 18 }
    const alone = roomTonight(saved('M42'), [], DEFAULT_SETTINGS, around)
    const shared = roomTonight(saved('M42'), [saved('M31'), saved('M45')], DEFAULT_SETTINGS, around)
    expect(alone.sec).toBeGreaterThan(shared.sec)
    expect(shared.sec).toBeGreaterThan(20 * 60)
  })
})

const variables = { cloudinessLevel: 1, lightPollutionLevel: 9, seeingLevel: 6, transparencyLevel: 7, moonGlowLevel: 1, humidityHazeLevel: 3 }

describe('how hard, how long, how visible', () => {
  const card = (id: string, hardware: Hardware, sqm: number) => imagingDifficulty(deep(id), { hardware, optics: computeOptics(hardware, 6), sqm })
  it('the Orion Nebula is easy from a city, the way every beginner’s photo shows', () => {
    expect(card('M42', refractor, 17.5).level).toBeLessThanOrEqual(2)
    expect(coreShots('M42', 60)).not.toBeNull()
  })
  it('the card names the same hours as the Photos step', () => {
    const t = deep('M101')
    const camera = typicalCamera(refractor)
    const { hours } = photoTime({ target: { id: t.id, type: t.type, mag: t.mag, size: t.sizeArcmin, sharpless: null }, hardware: refractor, camera, modes: camera.modes, filter: 'None', nm: 7, sky: 20.5, darkSky: 20.5, longest: 300, goal: 'good' })
    expect(card('M101', refractor, 20.5).note).toContain(hours === 1 ? 'an hour' : `${hours} hours`)
  })
  it('bright star clusters are easy to photograph, as the Photos step says', () => {
    expect(card('NGC 869', refractor, 17.5)).toMatchObject({ level: 1, note: expect.stringContaining('an hour of photos already looks good') })
  })
  it('the Pleiades are plain to the eye, faint galaxies are not', () => {
    const o = computeOptics(eyes, 6)
    expect(eyeShows(deep('M45'), o, 7, variables, 18).share).toBeGreaterThan(0.5)
    expect(eyeShows(deep('M101'), o, 7, variables, 18).share).toBe(0)
  })
  it('the Andromeda Galaxy’s core shows in a telescope from a city', () => {
    expect(eyeShows(deep('M31'), computeOptics(dob, 6), 203, variables, 17.5).why).toBeNull()
  })
  it('people without a camera read about looking, not about photos', () => {
    for (const id of ['M42', 'M45', 'M13', 'M31']) for (const h of [dob, eyes]) expect(eyeNote(deep(id), computeOptics(h, 6))).not.toMatch(/expos|stack|mosaic|data/i)
  })
})

describe('the frame', () => {
  it('stays with the visitor’s own telescope for a big target', () => {
    for (const id of ['M31', 'M45', 'M42']) {
      const frame = defaultFrame(frameOptions(refractor, computeOptics(refractor, 6)), deep(id).size.map((x) => x / 60) as [number, number])
      expect(frame.kind, id).toBe('scope')
    }
  })
})

describe('Tonight’s best', () => {
  const best = (hardware: Hardware, lat: number, lon: number, timezone: string, bortle: number, at: string, n = 12) => {
    const profile = { version: 1, location: { label: '', lat, lon, timezone, bortle, bortleSource: 'user' }, viewingTime: at, hardware, updatedAt: '' }
    const m = buildSkyModel({ profile, conditions: null, viewingTime: new Date(at), overrides: {}, selectedId: null, showFigures: false } as unknown as Parameters<typeof buildSkyModel>[0])
    return bestOf(m.targets, n).map((t) => t.id)
  }
  it('its points add up to 100', () => {
    expect(Object.values(POINTS).reduce((a, b) => a + b, 0)).toBe(100)
  })
  it('has Orion on a Moonless January evening', () => {
    expect(best(refractor, 39.74, -104.99, 'America/Denver', 9, '2027-01-06T04:00:00Z', 10)).toContain('M42')
  })
  it('offers what the naked eye can see', () => {
    const ids = best(eyes, 33.45, -112.07, 'America/Phoenix', 8, '2026-12-27T02:00:00Z', 5)
    expect(ids).toContain('M45')
    expect(ids).not.toContain('neptune')
  })
  it('puts planets first for a planetary camera', () => {
    expect(best(planetary, 25.78, -80.2, 'America/New_York', 9, '2027-02-11T03:00:00Z', 3)).toEqual(expect.arrayContaining(['jupiter', 'mars']))
  })
})

it('finds the Magellanic Clouds on Wikipedia', () => {
  expect(wikiTitlesFor('ngc:ESO 56-115')).toContain('Large Magellanic Cloud')
  expect(wikiTitlesFor('ngc:NGC 292')).toContain('Small Magellanic Cloud')
})
