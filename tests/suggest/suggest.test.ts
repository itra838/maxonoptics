import { beforeAll, describe, expect, it } from 'vitest'
import { analyzeTrain } from '@/lib/astronomy/backfocus'
import { computeOptics } from '@/lib/astronomy/optics'
import { CUSTOM, resolveTrain, starterState, type SlotState, type TrainState } from '@/lib/backfocus/catalog'
import { decodeTrain, encodeTrain, matchStarter } from '@/lib/backfocus/permalink'
import { parseReasons } from '@/lib/suggest/reason'
import { createCommerce } from '@/lib/commerce'
import { DEFAULT_STATE, evaluate, isExample, withLabel, type PowerState } from '@/lib/power-check/state'
import { labelOf, toStorePack, type StorePack } from '@/lib/power-check/store-packs'
import { DEFAULT_DRAFT, hardwareFromDraft, type HardwareDraft } from '@/lib/sky-planner/hardware'
import { toItem, type StoreItem } from '@/lib/store/item'
import { suggestTrain, trainHasGap } from '@/lib/suggest/backfocus'
import { toPick } from '@/lib/suggest/core'
import { suggestPhoto } from '@/lib/suggest/photo'
import { powerHasGap, suggestPower } from '@/lib/suggest/power'
import { suggestSky, type SkyInput } from '@/lib/suggest/sky'
import { suggestFocus, suggestSun } from '@/lib/suggest/sun'
import type { Hardware } from '@/lib/astronomy/types'
import { suggestWeather, weatherNeedsStore } from '@/lib/suggest/weather'
import type { LostTo, Session } from '@/lib/scorecard/engine'

let items: StoreItem[] = []
let packs: StorePack[] = []
beforeAll(async () => {
  const all = await createCommerce({}).getProducts({ first: 5000 })
  items = all.map(toItem)
  packs = all.map(toStorePack).filter((x) => x !== null)
})
const item = (handle: string) => items.find((i) => i.handle === handle)!

describe('product links', () => {
  it('name the version, so the product page opens on it', () => {
    const f = item('lumenwick-duoband-7-nm-filter')
    expect(toPick(f, f.variants[1])).toMatchObject({ version: '2"', href: `/products/${f.handle}?v=${encodeURIComponent(f.variants[1].sku!)}` })
    expect(toPick(item('brackwater-m48-to-m42-adapter')).href).toBe('/products/brackwater-m48-to-m42-adapter')
  })
})

describe('12V tool', () => {
  const run = (p: Partial<PowerState>) => {
    const s = { ...DEFAULT_STATE, ...p }
    return { s, list: suggestPower(s, evaluate(s), items, packs) }
  }
  const small = [{ uid: 'a', item: 'mount-harmonic', dutyPct: 100 }]
  it('says nothing when the battery covers the night, or nothing is known', () => {
    expect(run({ capacity: 3000, unit: 'Wh' }).list).toEqual([])
    expect(run({ rig: [] }).list).toEqual([])
    expect(run({ capacity: null }).list).toEqual([])
    expect(run({ tempC: -28 }).list).toEqual([])
    expect(powerHasGap(DEFAULT_STATE, evaluate({ ...DEFAULT_STATE, capacity: 3000, unit: 'Wh' }))).toBe(false)
  })
  it('offers the pack that really covers the night, and the tool agrees once it is used', () => {
    const { s, list } = run({ capacity: 10000, rig: small })
    const pick = list.find((x) => x.id === 'power-pack')!.picks[0]
    const pack = packs.find((p) => p.handle === pick.handle)!
    expect(evaluate(withLabel(s, labelOf(pack))).outcome!.covers).toBe(true)
  })
  it('never offers a pack that falls short: mains instead, with a supply that covers the peak', () => {
    const { list } = run({})
    expect(list.map((x) => x.id)).not.toContain('power-pack')
    expect(list[0]).toMatchObject({ id: 'power-mains' })
    expect(list[0].picks[0].version).toBe('10 A')
    expect(list[0].free).toMatch(/insulated box/i)
  })
  it('replaces a weak output only with one that is listed as strong enough', () => {
    const { list } = run({ capacity: 3000, unit: 'Wh', rig: small, outputA: 1 })
    expect(list).toHaveLength(1)
    expect(item(list[0].picks[0].handle).x.supplyAmps).toBeGreaterThanOrEqual(1.2)
  })
  it('suggests a dew controller only while straps run at full power', () => {
    const rig = (dutyPct: number) => [...small, { uid: 'b', item: 'dew-11', dutyPct }]
    expect(run({ rig: rig(100) }).list.map((x) => x.id)).toContain('power-dew')
    expect(run({ rig: rig(60) }).list.map((x) => x.id)).not.toContain('power-dew')
  })
  it('suggests a controller for a laptop, and at most two things in all', () => {
    const { list } = run({ rig: [...small, { uid: 'b', item: 'computer-laptop', dutyPct: 100 }, { uid: 'c', item: 'dew-11', dutyPct: 100 }] })
    expect(list.map((x) => x.id)).toContain('power-laptop')
    expect(list.length).toBeLessThanOrEqual(2)
  })
})

describe('Backfocus tool', () => {
  const analyze = (s: TrainState) => analyzeTrain(resolveTrain(s))
  const run = (s: TrainState) => suggestTrain(s, analyze(s), items)
  const port = (thread: 'M42' | 'M48' | 'M54', gender: 'male' | 'female') => ({ thread, gender })
  const camera = (specMm: number, thread: 'M42' | 'M48' | 'M54' = 'M48'): SlotState => ({ uid: 'cam', kind: 'camera', item: CUSTOM, specMm, front: port(thread, 'female') })
  const train = (...slots: SlotState[]): TrainState => ({ corrector: { uid: 'corrector', kind: 'corrector', item: 'generic-55-m48' }, slots, glass: [], basis: 'measured' })
  const ring = (specMm: number): SlotState => ({ uid: `r${specMm}`, kind: 'spacer', item: CUSTOM, specMm, front: port('M48', 'female'), rear: port('M48', 'male') })

  it('says nothing about a train that is right, or not finished', () => {
    expect(run(train(ring(37.5), camera(17.5)))).toEqual([])
    expect(trainHasGap(analyze(train(ring(37.5), camera(17.5))))).toBe(false)
    expect(run(train({ ...camera(17.5), specMm: undefined }))).toEqual([])
  })
  it('joins threads that do not meet, before it talks about spacing', () => {
    const s = train(ring(35.5), camera(17.5, 'M42'))
    const [x, ...rest] = run(s)
    expect(rest).toEqual([])
    expect(x.picks[0].handle).toBe('brackwater-m48-to-m42-adapter')
    const after = analyze(x.next!)
    expect(after.joints.every((j) => j.result === 'ok')).toBe(true)
    expect(after.deltaMm).toBe(0)
    expect(x.why).toContain('on the calculated plane')
  })
  it.each([[17.5, 37.5], [12.5, 42.5], [40, 15], [44.7, 10.3]])('fills the gap behind a camera of %f mm', (mm, gap) => {
    const [x] = run(train(camera(mm)))
    expect(x.id).toBe('train-spacing')
    const after = analyze(x.next!)
    expect(Math.abs(after.deltaMm!)).toBeLessThanOrEqual(Math.min(0.5, gap * 0.2))
    expect(run(x.next!)).toEqual([])
    expect(x.picks.length).toBeLessThanOrEqual(2)
  })
  it('swaps spacers that are too long for shorter ones', () => {
    const [x] = run(train(ring(45), camera(17.5)))
    expect(x).toMatchObject({ id: 'train-spacing', kind: 'swap' })
    expect(Math.abs(analyze(x.next!).deltaMm!)).toBeLessThanOrEqual(0.5)
    expect(x.next!.slots.some((y) => y.uid === 'r45')).toBe(false)
  })
  it('names the part to leave out, and sells nothing, when that is the fix', () => {
    const rotator: SlotState = { uid: 'rot', kind: 'rotator', item: CUSTOM, name: 'My rotator', specMm: 16, front: port('M48', 'female'), rear: port('M48', 'male') }
    const [x] = run(train(rotator, camera(45)))
    expect(x).toMatchObject({ kind: 'tip', picks: [] })
    expect(x.why).toContain('My rotator')
  })
  it('stays quiet when no listed part has the right thread', () => {
    const s = { ...train(camera(17.5)), corrector: { uid: 'corrector', kind: 'corrector' as const, item: CUSTOM, specMm: 55, rear: { thread: 'M63' as const, gender: 'male' as const } } }
    expect(run({ ...s, slots: [{ ...camera(17.5), front: { thread: 'M63', gender: 'female' } }] })).toEqual([])
  })
  it('keeps a tried part in the page address', () => {
    const [x] = run(train(camera(17.5)))
    const back = decodeTrain(encodeTrain(x.next!))!
    expect(analyze(back.state).deltaMm).toBe(analyze(x.next!).deltaMm)
  })
  it('handles every example train', () => {
    for (const id of ['color', 'mono', 'sct'] as const) for (const x of run(starterState(id))) expect(x.why).not.toMatch(/undefined|NaN/)
  })
})

describe('Sky Explorer', () => {
  const sky = (d: Partial<HardwareDraft>, more: Partial<SkyInput> = {}): SkyInput => {
    const hardware = hardwareFromDraft({ ...DEFAULT_DRAFT, ...d })
    return { hardware, optics: computeOptics(hardware, 5), bortle: 4, moon: { illumination: 0.1, up: false }, dewSpread: 9, target: null, ...more }
  }
  const nebula = { name: 'Test Nebula', type: 'emission' as const, sizeArcmin: [30, 30] as [number, number] }
  const galaxy = { ...nebula, name: 'Test Galaxy', type: 'galaxy' as const }
  const mars = { name: 'Mars', type: 'planet' as const, sizeArcmin: [0.3, 0.3] as [number, number] }
  const imaging = { kind: 'imaging', telescopeId: 'frac-72', cameraId: 'osc-533' } as const
  const ids = (i: SkyInput) => suggestSky(i, items).map((x) => x.id)
  const one = (i: SkyInput, id: string) => suggestSky(i, items).find((x) => x.id === id)

  it('says nothing on a good night with gear that suits the target', () => {
    expect(ids(sky(imaging, { target: nebula }))).toEqual([])
    expect(ids(sky({}, { target: nebula }))).toEqual([])
  })
  it('matches the filter to the camera: color or mono, and big enough for the sensor', () => {
    const small = one(sky(imaging, { bortle: 7, target: nebula }), 'sky-filter')!
    expect(small.picks[0]).toMatchObject({ handle: 'lumenwick-duoband-7-nm-filter', version: '1.25"' })
    expect(one(sky({ ...imaging, cameraId: 'osc-apsc' }, { bortle: 7, target: nebula }), 'sky-filter')!.picks[0].version).toBe('2"')
    expect(one(sky({ ...imaging, cameraId: 'mono-apsc' }, { bortle: 7, target: nebula }), 'sky-filter')!.picks[0].handle).toContain('h-alpha')
    expect(one(sky({}, { bortle: 7, target: nebula }), 'sky-filter')!.picks[0].handle).toContain('uhc')
  })
  it('offers no filter where none helps, or none can be fitted', () => {
    expect(ids(sky(imaging, { bortle: 8, target: galaxy }))).toEqual([])
    expect(ids(sky({ kind: 'imaging', telescopeId: 'smart-50' }, { bortle: 8, target: nebula }))).not.toContain('sky-filter')
    expect(ids(sky({ ...imaging, cameraId: 'ff-mirrorless' }, { bortle: 7, target: nebula }))).toContain('sky-filter')
  })
  it('suits dew control to the telescope, and sells none to a Dobsonian', () => {
    expect(one(sky({ telescopeId: 'sct-203' }, { dewSpread: 1 }), 'sky-dew')!.picks[0]).toMatchObject({ handle: 'brackwater-flexible-dew-shield', version: '8 in Tube' })
    expect(one(sky({ telescopeId: 'frac-80' }, { dewSpread: 1 }), 'sky-dew')!.picks[0].version).toBe('3–4 in Tube')
    expect(one(sky({ telescopeId: 'dob-203' }, { dewSpread: 1 }), 'sky-dew')!.picks).toEqual([])
    expect(one(sky({ telescopeId: 'sct-279' }, { dewSpread: 1 }), 'sky-dew')!.picks).toEqual([])
    expect(ids(sky({ kind: 'none' }, { dewSpread: 1 }))).not.toContain('sky-dew')
  })
  it('picks the eyepiece or Barlow from the numbers', () => {
    const e = one(sky({}, { target: mars }), 'sky-eyepiece')!
    const mm = Number(/[\d.]+/.exec(e.picks[0].version)![0])
    expect(1200 / mm).toBeLessThanOrEqual(202)
    expect(1200 / mm).toBeGreaterThan(125)
    expect(ids(sky({ eyepieceId: 'ep-6-planetary' }, { target: mars }))).toEqual([])
    expect(one(sky({ ...imaging, telescopeId: 'sct-203', cameraId: 'planetary-2um' }, { target: mars }), 'sky-barlow')).toBeUndefined()
    expect(one(sky({ ...imaging, telescopeId: 'newt-200', cameraId: 'planetary-2um' }, { target: mars }), 'sky-barlow')!.picks[0].version).toBe('3×')
  })
  it('offers a wider eyepiece only when the target then fits', () => {
    const wide = { ...nebula, sizeArcmin: [75, 60] as [number, number] }
    expect(one(sky({}, { target: wide }), 'sky-wide')!.picks[0].version).toBe('32 mm')
    expect(ids(sky({}, { target: { ...wide, sizeArcmin: [300, 200] } }))).toEqual([])
  })
  it('offers a reducer only when the target then fits the frame', () => {
    const o = sky(imaging, { target: { ...galaxy, sizeArcmin: [100, 60] } })
    expect(ids(o)).toContain('sky-reducer')
    expect(ids(sky(imaging, { target: { ...galaxy, sizeArcmin: [180, 60] } }))).not.toContain('sky-reducer')
    expect(ids(sky({ ...imaging, telescopeId: 'frac-61' }, { target: { ...galaxy, sizeArcmin: [120, 60] } }))).not.toContain('sky-reducer')
  })
  it('keeps to three, two of them products, each with a reason and a free step', () => {
    for (const telescopeId of ['smart-50', 'frac-72', 'dob-203', 'newt-200', 'sct-203', 'lens-135', 'custom']) {
      for (const kind of ['visual', 'imaging', 'none'] as const) {
        for (const target of [nebula, galaxy, mars, { ...mars, type: 'moon' as const, name: 'Moon' }, null]) {
          const list = suggestSky(sky({ kind, telescopeId }, { bortle: 8, moon: { illumination: 0.9, up: true }, dewSpread: 0.5, target }), items)
          expect(list.length).toBeLessThanOrEqual(3)
          expect(list.filter((x) => x.picks.length).length).toBeLessThanOrEqual(2)
          for (const x of list) {
            expect(x.why).not.toMatch(/undefined|NaN|Infinity/)
            if (x.picks.length) expect(x.free).toBeTruthy()
          }
        }
      }
    }
  })
  it('still gives the free advice when the store does not load', () => {
    expect(suggestSky(sky({ telescopeId: 'sct-203' }, { dewSpread: 1 }), []).every((x) => x.kind === 'tip')).toBe(true)
  })
})

describe('Weather scorecard', () => {
  const out = (lost: LostTo[], usedHours: number | null = 3): Session => ({
    night: '2026-12-01', place: { label: 'x', lat: 40, lon: -105, timezone: 'America/Denver' }, start: 7, end: 12, source: 'auto', forecast: { cloud: 10 }, seen: { cloud: 0 }, usedHours, lost, note: '',
  })
  const refractor = hardwareFromDraft({ ...DEFAULT_DRAFT, telescopeId: 'frac-80' })
  it('waits for a pattern', () => {
    expect(suggestWeather([], refractor, items)).toEqual([])
    expect(suggestWeather([out(['dew']), out([]), out(['cloud']), out(['cloud'])], refractor, items)).toEqual([])
    // A full night, or a night indoors, lost no time.
    expect(suggestWeather([out(['dew'], 5), out(['dew'], null)], refractor, items)).toEqual([])
  })
  it('offers a strap in the size of the telescope, with the free fix first', () => {
    const sessions = [out(['dew']), out(['dew']), out([], 5)]
    expect(weatherNeedsStore(sessions, refractor)).toBe(true)
    const [s] = suggestWeather(sessions, refractor, items)
    expect(s).toMatchObject({ id: 'weather-dew', kind: 'add' })
    expect(s.why).toContain('cut short 2 of your 3 nights out')
    expect(s.free).toBeTruthy()
    expect(s.picks).toHaveLength(1)
    expect(s.picks[0].handle).toBe('brackwater-dew-heater-strap')
  })
  it('sells nothing when the telescope is unknown, or needs no heater', () => {
    const sessions = [out(['dew', 'wind']), out(['dew', 'wind'])]
    expect(weatherNeedsStore(sessions, null)).toBe(false)
    for (const h of [null, hardwareFromDraft({ ...DEFAULT_DRAFT, telescopeId: 'dob-203' })]) {
      const list = suggestWeather(sessions, h, items)
      expect(list.map((s) => s.id)).toEqual(['weather-dew', 'weather-wind'])
      expect(list.every((s) => s.kind === 'tip' && !s.picks.length)).toBe(true)
    }
  })
})

describe('The Sun and focusing', () => {
  const hw = (p: Partial<Hardware>) => ({ mode: 'imaging', apertureMm: 103, focalLengthMm: 700, telescopeId: null, cameraId: null, label: '103 mm', consideringFirstScope: false, eyepieceId: null, eyepieceFocalMm: 0, eyepieceAfovDeg: 0, pixelUm: 3.76, sensorWidthPx: 6248, sensorHeightPx: 4176, ...p }) as Hardware
  it('offers one solar filter that fits the tube, after a free way to see the Sun', () => {
    const [s, ...rest] = suggestSun(hw({}), items)
    expect(rest).toHaveLength(0)
    expect(s.picks[0].version).toMatch(/3\.2–4\.1/)
    expect(s.free).toBeTruthy()
  })
  it('stays silent without a telescope, and for sizes no filter is listed for', () => {
    expect(suggestSun(hw({ mode: 'naked-eye', apertureMm: 0 }), items)).toHaveLength(0)
    expect(suggestSun(hw({ apertureMm: 900 }), items)).toHaveLength(0)
    expect(suggestFocus(hw({ apertureMm: 900 }), items)).toHaveLength(0)
  })
  it('offers a focusing mask to photographers only', () => {
    expect(suggestFocus(hw({}), items)[0].picks[0].version).toMatch(/90–130/)
    expect(suggestFocus(hw({ mode: 'visual' }), items)).toHaveLength(0)
  })
})

describe('check my photo', () => {
  it('stays silent without a gap', () => {
    expect(suggestPhoto(null, items)).toEqual([])
    expect(suggestPhoto({ kind: 'mirrors', offPercent: 6 }, items)).toEqual([])
    expect(suggestPhoto({ kind: 'soft', arcsec: 8, apertureMm: 2000 }, items)).toEqual([])
  })
  it('offers a mask that fits the opening, a motor for creeping focus and a laser for mirrors, free fix included', () => {
    for (const gap of [{ kind: 'soft', arcsec: 8, apertureMm: 100 }, { kind: 'drift', percent: 30 }, { kind: 'mirrors', offPercent: 15 }] as const) {
      const [s, ...rest] = suggestPhoto(gap, items)
      expect(rest).toEqual([])
      expect(s.picks).toHaveLength(1)
      expect(s.free).toBeTruthy()
    }
    expect(suggestPhoto({ kind: 'soft', arcsec: 8, apertureMm: 100 }, items)[0].picks[0].version).toMatch(/\d+[–-]\d+ mm/)
  })
})

describe('check my photo: tilt, corners and movement', () => {
  it('names the numbers, a free fix, and one part that settles it', () => {
    const [tilt] = suggestPhoto({ kind: 'tilt', percent: 34.4 }, items)
    expect(tilt.why).toMatch(/34% wider/)
    expect(tilt.why).toMatch(/M54/)
    for (const [tube, handle] of [['refractor', 'flattener'], ['newtonian', 'coma-corrector'], ['sct', 'sct-reducer']] as const) {
      const [s] = suggestPhoto({ kind: 'corners', percent: 40, tube }, items)
      expect(s.picks[0].handle).toContain(handle)
      expect(s.free).toBeTruthy()
    }
  })
  it('offers a guide camera with a scope it fits, and only for long exposures', () => {
    const gap = { kind: 'moved', longerPercent: 45, exposureSec: 300, focalMm: 480 } as const
    expect(suggestPhoto(gap, items)[0].picks.map((p) => p.handle)).toEqual(['quorvane-q290m-mini-guide-camera', 'quorvane-guide-scope-30-f-4'])
    expect(suggestPhoto({ ...gap, focalMm: 1500 }, items)[0].picks[1].handle).toBe('quorvane-guide-scope-50-f-4')
    expect(suggestPhoto({ ...gap, exposureSec: 30 }, items)).toEqual([])
  })
})

describe('on the way to the store', () => {
  it('an untouched example is recognized, and stops being one with the first change', () => {
    expect(isExample(DEFAULT_STATE)).toBe(true)
    expect(isExample({ ...DEFAULT_STATE, hours: 9 })).toBe(false)
    expect(isExample({ ...DEFAULT_STATE, capacity: 81000 })).toBe(false)
    expect(matchStarter(starterState('color'))).toBe('color')
  })
  it('keeps a reason for a day, and only one that leads back to a tool', () => {
    const r = { handle: 'a', tool: 'Backfocus calculator', title: 't', why: 'w', back: '/tools/backfocus?x=1', tab: false, at: 1000 }
    expect(parseReasons(JSON.stringify([r]), 2000)).toEqual([r])
    expect(parseReasons(JSON.stringify([r]), 1000 + 86_400_001)).toEqual([])
    expect(parseReasons(JSON.stringify([{ ...r, back: 'https://example.com' }]), 2000)).toEqual([])
    expect(parseReasons('nonsense')).toEqual([])
  })
})
