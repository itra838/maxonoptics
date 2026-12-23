import { describe, expect, it } from 'vitest'
import { getCommerce } from '@/lib/commerce'
import { CHARGE_ZONES, CHEMISTRIES, CHEMISTRY_IDS, SOURCES, capacityPct, chargeVerdict } from '@/lib/power-check/chemistry'
import { averageWatts, loadWatts, readLabel, requiredWh, runBudget, type Budget, type Label } from '@/lib/power-check/engine'
import { GEAR, findGear, toLoad } from '@/lib/power-check/gear'
import { DEFAULT_STATE, STARTERS, autoDelivery, decodeState, encodeState, evaluate, matchStarter, withLabel } from '@/lib/power-check/state'
import { loadStorePacks } from '@/lib/power-check/store-packs'

const label = (p: Partial<Label>): Label => ({ capacity: 80000, unit: 'mAh', volts: 3.2, chemistry: 'lfp', printedWh: null, ...p })
const codes = (p: Partial<Label>) => readLabel(label(p)).findings.map((f) => f.code)
const budget = (p: Partial<Budget> = {}): Budget => ({ chemistry: 'lfp', tempC: 25, healthPct: 100, reservePct: 0, delivery: 'direct', hours: 8, ...p })

describe('label', () => {
  it('80,000 mAh at 3.2 V is 256 Wh, or 21.3 Ah at 12 V, not 80 Ah', () => {
    const r = readLabel(label({}))
    expect(r.wh).toBeCloseTo(256)
    expect(r.ahAt12).toBeCloseTo(21.333, 2)
    expect(r.mythWh).toBeCloseTo(960)
    expect(r.overstated).toBeCloseTo(3.75)
  })
  it("matches Anker's own example: 20,000 mAh at 3.7 V is 74 Wh", () => {
    expect(readLabel(label({ capacity: 20000, volts: 3.7, chemistry: 'liion' })).wh).toBeCloseTo(74)
  })
  it('a true 12.8 V battery is not a myth', () => {
    const r = readLabel(label({ capacity: 50, unit: 'Ah', volts: 12.8 }))
    expect(r.wh).toBeCloseTo(640)
    expect(r.overstated).toBeNull()
  })
  it('assumes the lower usual voltage when none is printed, and says so', () => {
    expect(readLabel(label({ volts: null })).wh).toBeCloseTo(256)
    expect(readLabel(label({ volts: null, chemistry: 'liion' })).wh).toBeCloseTo(288)
    expect(codes({ volts: null })).toContain('volts-assumed')
  })
  it('does not credit LiFePO4 with a 3.65 or 3.7 V label', () => {
    for (const volts of [3.65, 3.7]) {
      expect(readLabel(label({ volts })).wh).toBeCloseTo(256)
      expect(codes({ volts })).toContain('wrong-voltage')
    }
    expect(codes({ volts: 3.7, chemistry: 'liion' })).not.toContain('wrong-voltage')
  })
  it('uses the smaller energy when Wh and mAh disagree', () => {
    expect(readLabel(label({ printedWh: 200 })).wh).toBe(200)
    expect(readLabel(label({ printedWh: 296 })).wh).toBeCloseTo(256)
    expect(codes({ printedWh: 296 })).toContain('wh-mismatch')
    expect(codes({ printedWh: 256 })).toEqual(['wh-wins'])
    // Two figures can agree with each other and still both use the wrong voltage.
    expect(codes({ volts: 3.65, printedWh: 292 })).toEqual(['wrong-voltage'])
    expect(readLabel(label({ volts: 3.65, printedWh: 292 })).wh).toBeCloseTo(256)
  })
  it('sorts packs by the FAA limits', () => {
    const f = (capacity: number) => readLabel(label({ capacity, unit: 'Wh' })).flight
    expect([f(100), f(100.1), f(160), f(161)]).toEqual(['cabin', 'approval', 'approval', 'forbidden'])
    expect(readLabel(label({ chemistry: 'lead', capacity: 35, unit: 'Ah', volts: 12 })).flight).toBe('not-lithium')
  })
  it('gives nothing for an empty or zero capacity', () => {
    expect(readLabel(label({ capacity: null })).wh).toBeNull()
    expect(readLabel(label({ capacity: 0 })).wh).toBeNull()
  })
})

describe('cold capacity', () => {
  it('returns the published points', () => {
    expect([25, 0, -10, -20].map((t) => capacityPct('lfp', t))).toEqual([100, 80, 60, 50])
    expect([25, 0, -10, -20].map((t) => capacityPct('liion', t))).toEqual([100, 80, 75, 70])
  })
  it('never exceeds Lifeline’s 60% for AGM at −18 °C', () => {
    expect(capacityPct('lead', -18, 0.05)!).toBeLessThanOrEqual(60)
  })
  it('never rises with cold or load, and never passes 100%', () => {
    for (const id of CHEMISTRY_IDS) for (const rate of [0.01, 0.05, 0.08, 0.2, 0.7, 1, 3]) {
      let last = 0
      for (let t = -20; t <= 45; t++) {
        const p = capacityPct(id, t, rate)!
        expect(p).toBeGreaterThanOrEqual(last)
        expect(p).toBeLessThanOrEqual(100)
        expect(capacityPct(id, t, rate * 1.5)!).toBeLessThanOrEqual(p + 1e-9)
        last = p
      }
    }
  })
  it('refuses to guess below the rated range', () => {
    for (const id of CHEMISTRY_IDS) expect(capacityPct(id, -20.1)).toBeNull()
  })
})

describe('budget', () => {
  it('multiplies out by hand: 256 Wh at 0 °C, 20% reserve, converted', () => {
    const o = runBudget(256, 50, budget({ tempC: 0, reservePct: 20, delivery: 'converted' }))
    expect(o.usableWh).toBeCloseTo(256 * 0.8 * 0.8 * 0.8)
    expect(o.hours).toBeCloseTo(2.62, 2)
    expect(o.covers).toBe(false)
    expect(o.stages.at(-1)!.wh).toBeCloseTo(o.usableWh!)
    expect(o.stages.map((s) => s.id)).toEqual(['label', 'cold', 'reserve', 'delivery'])
  })
  it('the required label covers the night exactly', () => {
    for (const chemistry of CHEMISTRY_IDS) for (const tempC of [-20, -5, 20]) {
      const b = budget({ chemistry, tempC, reservePct: 30, delivery: 'converted' })
      const wh = requiredWh(50, b)!
      expect(runBudget(wh * 1.0001, 50, b).covers).toBe(true)
      expect(runBudget(wh * 0.99, 50, b).covers).toBe(false)
    }
  })
  it('has no runtime without a load or below the rated range', () => {
    expect(runBudget(256, 0, budget()).hours).toBeNull()
    expect(runBudget(256, 50, budget({ tempC: -25 })).hours).toBeNull()
    expect(requiredWh(50, budget({ tempC: -25 }))).toBeNull()
  })
})

describe('charging', () => {
  it('never allows lithium below freezing or advises it under 5 °C', () => {
    for (const id of ['lfp', 'liion'] as const) {
      for (let t = -30; t < 0; t++) expect(chargeVerdict(id, t).level).toBe('stop')
      expect(chargeVerdict(id, 0).level).toBe('wait')
      expect(chargeVerdict(id, 4.9).level).toBe('wait')
      expect(chargeVerdict(id, 5).level).toBe('slow')
      expect(chargeVerdict(id, 20).level).toBe('ok')
      expect(chargeVerdict(id, 45).level).toBe('ok')
      expect(chargeVerdict(id, 46).level).toBe('stop')
    }
  })
  it('defers to the manual in both directions, and never turns green because of it', () => {
    expect(chargeVerdict('lfp', 8, 10).level).toBe('stop')
    expect(chargeVerdict('lfp', -10, -20).level).toBe('manual')
    expect(chargeVerdict('lfp', 8, 0).level).toBe('slow')
    expect(chargeVerdict('lfp', 50, -20).level).toBe('stop')
  })
  it('warns about frozen lead-acid', () => {
    expect(chargeVerdict('lead', -5)).toMatchObject({ level: 'slow', maxRateC: 0.2 })
    expect(chargeVerdict('lead', -5).text).toMatch(/frozen/)
    expect(chargeVerdict('lead', -21).level).toBe('stop')
  })
  it('zones run cold to hot and end open', () => {
    for (const z of Object.values(CHARGE_ZONES)) {
      expect(z.map((x) => x.below)).toEqual([...z.map((x) => x.below)].sort((a, b) => a - b))
      expect(z.at(-1)!.below).toBe(Infinity)
    }
  })
})

describe('gear', () => {
  it('scales the cooler between the two published figures', () => {
    const at = (dutyPct: number) => loadWatts(toLoad({ uid: 'x', item: 'camera-cooled', dutyPct }))
    expect([at(0), at(50), at(100)].map((x) => Math.round(x * 100) / 100)).toEqual([4.7, 20.35, 36])
  })
  it('a measured wattage replaces the listed one', () => {
    expect(averageWatts([toLoad({ uid: 'x', item: 'camera-cooled', dutyPct: 10, watts: 21 }), toLoad({ uid: 'y', item: 'custom', dutyPct: 100, watts: 4 })])).toBe(25)
  })
  it('dew straps agree with the Dew-Not listings', () => {
    expect(findGear('dew-guide')!.maxW).toBeCloseTo(3.1)
  })
  it('names a source for every item', () => {
    for (const g of GEAR) expect(g.source.length).toBeGreaterThan(20)
  })
})

describe('sources', () => {
  it('every chemistry points at listed sources, and none is unused', () => {
    const ids = SOURCES.map((s) => s.id)
    for (const c of Object.values(CHEMISTRIES)) for (const s of c.sources) expect(ids).toContain(s)
    for (const s of SOURCES) expect(s.url).toMatch(/^https:\/\//)
  })
})

describe('state', () => {
  it('survives the address', () => {
    const s = { ...DEFAULT_STATE, printedWh: 250, healthPct: 80, reservePct: 10, delivery: 'direct' as const, outputA: 5, chargeC: 12, manualMinC: -3 }
    const back = decodeState(encodeState(s))!
    const plain = (x: typeof s) => ({ ...x, rig: x.rig.map((r) => ({ ...r, uid: '' })) })
    expect(plain(back as typeof s)).toEqual(plain(s))
  })
  it('drops bad values', () => {
    const s = decodeState('?v=1&c=uranium&u=kWh&q=-5&cv=9&t=900&h=0&g=nope_50&g=custom_100_9999&d=x')!
    expect(s).toMatchObject({ chemistry: 'lfp', unit: 'mAh', capacity: null, volts: null, tempC: DEFAULT_STATE.tempC, hours: 8, delivery: null })
    expect(s.rig).toHaveLength(1)
    expect(s.rig[0].watts).toBeUndefined()
    expect(decodeState('?utm=1')).toBeNull()
  })
  it('recognizes its examples and picks the cautious delivery', () => {
    for (const x of STARTERS) expect(matchStarter(withLabel(DEFAULT_STATE, x.part))).toBe(x.id)
    const d = (id: string) => autoDelivery(withLabel(DEFAULT_STATE, STARTERS.find((x) => x.id === id)!.part))
    expect([d('station'), d('bank'), d('lfp12'), d('agm')]).toEqual(['converted', 'converted', 'direct', 'direct'])
    expect(autoDelivery({ ...DEFAULT_STATE, unit: 'Wh', volts: null })).toBe('converted')
  })
  it('evaluates the default rig', () => {
    const e = evaluate(DEFAULT_STATE)
    expect(e.watts).toBeCloseTo(65.2)
    expect(e.outcome!.hours).toBeCloseTo((256 * 0.7 * 0.8 * 0.8) / 65.2)
  })
})

it('finds the store’s 12 V packs', async () => {
  const packs = await loadStorePacks()
  expect(getCommerce()).toBeTruthy()
  expect(packs.length).toBeGreaterThan(0)
  for (const p of packs) expect(p.wh).toBeGreaterThan(0)
}, 20_000)
