import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import raw from '@/data/astronomy/backfocus-catalog.json'
import { analyzeTrain } from '@/lib/astronomy/backfocus'
import {
  CATALOG, STARTERS, addSlot, moveSlot, removeSlot, resolveTrain, starterState, type TrainState,
} from '@/lib/backfocus/catalog'
import { decodeTrain, encodeTrain, matchStarter } from '@/lib/backfocus/permalink'
import { REFERENCE_SHELF } from '@/lib/backfocus/reference-shelf'

const Port = z.strictObject({
  thread: z.enum(['M42', 'M48', 'M54', 'M63', 'M68', 'SCT', 'BOLT', 'OTHER']).nullable(),
  gender: z.enum(['male', 'female']).nullable(),
})
const Source = { evidence: z.enum(['manufacturer', 'retailer', 'convention']), source: z.string().min(1), url: z.url({ protocol: /^https$/ }).optional(), note: z.string().optional() }
const Schema = z.strictObject({
  revision: z.iso.date(),
  correctors: z.array(z.strictObject({ id: z.string(), name: z.string(), backfocus_required_mm: z.number().positive().nullable(), thread_interface: Port, tolerance_mm: z.number().positive().nullable(), datum: z.string(), ...Source })),
  parts: z.array(z.strictObject({
    id: z.string(), kind: z.enum(['spacer', 'adapter', 'shim', 'tilt', 'oag', 'rotator', 'wheel', 'drawer', 'camera']), name: z.string(),
    optical_path_length_mm: z.number().nonnegative().nullable(), front: Port, rear: Port, published_range_mm: z.tuple([z.number(), z.number()]).optional(),
    includes_tilt_plate: z.boolean().optional(), store_handles: z.array(z.string()).optional(), ...Source,
  })),
  filters: z.array(z.strictObject({ id: z.string(), name: z.string(), filter_thickness_mm: z.number().positive().nullable(), refractive_index: z.number().min(1), store_handles: z.array(z.string()).optional(), ...Source })),
})

describe('catalog', () => {
  it('matches its schema', () => {
    expect(Schema.safeParse(raw).error).toBeUndefined()
  })
  it('has unique, link-safe ids', () => {
    const ids = [...raw.correctors, ...raw.parts, ...raw.filters].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.every((i) => /^[a-z0-9-]+$/.test(i) && i !== 'custom')).toBe(true)
  })
  it('gives a link for every figure it calls verified', () => {
    for (const x of [...raw.correctors, ...raw.parts, ...raw.filters]) if (x.evidence === 'manufacturer') expect(x.url, x.id).toBeTruthy()
  })
})

const delta = (s: TrainState) => analyzeTrain(resolveTrain(s)).deltaMm

describe('starter trains', () => {
  it('shows a clean 55 mm stack falling short once the filter is in', () => {
    const a = analyzeTrain(resolveTrain(starterState('color')))
    expect(a.assembledMm).toBe(55)
    expect(a.deltaMm).toBe(-0.681)
  })
  it('all resolve to known catalog items with a known difference', () => {
    for (const s of STARTERS) expect(delta(starterState(s.id)), s.id).not.toBeNull()
  })
  it('reaches 90.3 mm on the SCT example with the filter ahead of the corrector', () => {
    const a = analyzeTrain(resolveTrain(starterState('sct')))
    expect(a.deltaMm).toBe(0)
    expect(a.findings.map((f) => f.code)).toContain('glass-ahead')
  })
})

describe('editing the train', () => {
  it('keeps the camera last whatever is added or moved', () => {
    let s = addSlot(starterState('color'), 'zwo-oag')
    expect(s.slots.at(-1)?.kind).toBe('camera')
    s = moveSlot(s, s.slots[0].uid, 99)
    expect(s.slots.at(-1)?.kind).toBe('camera')
    expect(s.slots.at(-2)?.item).toBe('zwo-m48-m48-16-5')
  })
  it('rehosts glass when its holder is removed', () => {
    const s = starterState('color')
    const after = removeSlot(s, s.glass[0].host)
    expect(after.slots.some((x) => x.uid === after.glass[0].host)).toBe(true)
  })
  it('never removes the camera', () => {
    const s = starterState('color')
    expect(removeSlot(s, s.slots.at(-1)!.uid)).toEqual(s)
  })
  it('marks a hand-entered length as user evidence, even on a verified part', () => {
    const s = starterState('color')
    s.slots[1].specMm = 21.2
    expect(resolveTrain(s).parts[1].evidence).toBe('user')
  })
})

/** uids are session-local, so compare trains by position. */
const shape = (s: TrainState) => {
  const at = new Map(s.slots.map((x, i) => [x.uid, i]))
  return {
    corrector: { ...s.corrector, uid: 0 }, slots: s.slots.map((x) => ({ ...x, uid: 0 })),
    glass: s.glass.map((g) => ({ ...g, uid: 0, host: g.host === 'ahead' ? 'ahead' : at.get(g.host) })), basis: s.basis,
  }
}
const roundTrip = (s: TrainState) => decodeTrain(`?${encodeTrain(s)}`)

describe('permalink', () => {
  it.each(STARTERS.map((s) => s.id))('round-trips the %s starter', (id) => {
    const s = starterState(id)
    const back = roundTrip(s)!
    expect(shape(back.state)).toEqual(shape(s))
    expect(back.issues).toEqual([])
  })
  it('round-trips overrides, caliper readings, glass, notes and toggles', () => {
    const s = starterState('color')
    s.basis = 'spec'
    s.corrector = { ...s.corrector, item: 'custom', name: 'My 0.8× (old) & "odd"_reducer', specMm: 62.35, seatOffsetMm: -0.15, rear: { thread: 'M63', gender: 'female' } }
    s.slots[0] = { ...s.slots[0], item: 'custom', name: 'a_b%5Fc.d~e+f', specMm: 7.25, measuredMm: 7.19, front: { thread: null, gender: null }, rear: { thread: 'SCT', gender: 'male' }, notes: "l'été 100% #1 [x](y)" }
    s.slots[1].measuredMm = 20.96
    s.glass.push({ uid: 'g9', item: 'custom', name: 'Window', thicknessMm: 1.1, index: 1.473, host: s.slots[2].uid, on: false })
    s.glass[0].host = 'ahead'
    const back = roundTrip(s)!
    expect(shape(back.state)).toEqual(shape(s))
    expect(analyzeTrain(resolveTrain(back.state)).deltaMm).toBe(delta(s))
  })
  it('is stable when encoded again and safe inside a Markdown link', () => {
    const s = starterState('color')
    s.slots[0].notes = 'shim (red) *2*'
    const q = encodeTrain(s)
    expect(encodeTrain(roundTrip(s)!.state)).toBe(q)
    expect(q).not.toMatch(/[()\s*<>"'[\]]/)
  })
  it('opens older links that chose the rule of thumb', () => {
    const back = decodeTrain(`${encodeTrain(starterState('color'))}&g=third`)!
    expect(back.issues).toEqual([])
    expect(delta(back.state)).toBe(-0.681)
  })
  it('returns null when the address carries no train', () => {
    expect(decodeTrain('')).toBeNull()
    expect(decodeTrain('?utm_source=x')).toBeNull()
  })
  it('survives damaged and hostile links', () => {
    const back = decodeTrain('?v=1&c=no-such-item&p=zwo-fd-m42_m.1e9_r.M99-male&p=%E0%A4%A&p=custom_k.camera_l.-5&f=custom_t.abc_h.42&m=zzz')!
    expect(back.issues.length).toBeGreaterThan(0)
    expect(back.state.slots.at(-1)?.kind).toBe('camera')
    const a = analyzeTrain(resolveTrain(back.state))
    expect(a.deltaMm === null || Number.isFinite(a.deltaMm)).toBe(true)
  })
  it('limits text and part count', () => {
    const back = decodeTrain(`?v=1&c=custom_n.${'x'.repeat(5000)}&${'p=zwo-oag&'.repeat(500)}`)!
    expect(back.state.corrector.name!.length).toBeLessThanOrEqual(80)
    expect(back.state.slots.length).toBeLessThanOrEqual(16)
  })
  it('says so when the link was saved against another catalog revision', () => {
    const q = encodeTrain(starterState('color')).replace(CATALOG.revision, '2020-01-01')
    expect(decodeTrain(`?${q}`)!.issues.join(' ')).toContain('2020-01-01')
  })
})

describe('matchStarter', () => {
  it.each(STARTERS.map((s) => s.id))('names the %s example, also after a permalink round trip', (id) => {
    expect(matchStarter(starterState(id))).toBe(id)
    expect(matchStarter(decodeTrain(encodeTrain(starterState(id)))!.state)).toBe(id)
  })
  it('names no example once the train is edited', () => {
    const s = starterState('color')
    expect(matchStarter({ ...s, slots: s.slots.map((x, i) => (i === 0 ? { ...x, measuredMm: 16.4 } : x)) })).toBeNull()
  })
})

describe('reference shelf', () => {
  it('lists the five titles exactly', () => {
    expect(REFERENCE_SHELF.map((r) => r.title)).toEqual([
      'Why 55 mm Backfocus Is a Starting Line, Not a Guarantee',
      'Filter Glass Thickness: When the 1/3 Rule Applies and When It Doesn’t',
      'Measuring Mechanical Zero vs. Caliper Guesswork on Reducers',
      'Backfocus vs. Sensor Tilt: Reading Corner Stars Without Chasing Shims',
      'Filter Wheels, Drawers, and OAGs: Auditing Stack Discrepancies Before Imaging',
    ])
  })
})
