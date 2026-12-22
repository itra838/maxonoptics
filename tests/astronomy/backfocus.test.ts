import { describe, expect, it } from 'vitest'
import {
  BK7_INDEX, BRACKET_OFFSETS, analyzeTrain, bracketMatrix, checkJoint, compareHolder, decomposeSpacing, glassShift, spacingChange,
  type Glass, type OpticalTrain, type Port, type TrainPart,
} from '@/lib/astronomy/backfocus'

const port = (thread: Port['thread'], gender: Port['gender']): Port => ({ thread, gender })
const part = (o: Partial<TrainPart> & Pick<TrainPart, 'uid' | 'kind' | 'specMm'>): TrainPart => ({
  name: o.uid, measuredMm: null, front: port('M48', 'female'), rear: port('M48', 'male'), evidence: 'manufacturer', ...o,
})
const glass = (o: Partial<Glass> = {}): Glass => ({
  uid: 'g', name: 'filter', thicknessMm: 3, refractiveIndex: 1.5, host: 'drawer', enabled: true, evidence: 'manufacturer', ...o,
})
const train = (o: Partial<OpticalTrain> = {}): OpticalTrain => ({
  corrector: { name: 'Flattener', nominalMm: 55, seatOffsetMm: 0, rear: port('M48', 'male'), toleranceMm: null, evidence: 'manufacturer' },
  parts: [
    part({ uid: 'ext', kind: 'spacer', specMm: 16.5 }),
    part({ uid: 'drawer', kind: 'drawer', specMm: 21, rear: port('M42', 'male') }),
    part({ uid: 'cam', kind: 'camera', specMm: 17.5, front: port('M42', 'female') }),
  ],
  glass: [], method: 'exact', basis: 'measured', ...o,
})
const codes = (t: OpticalTrain) => analyzeTrain(t).findings.map((f) => f.code)

describe('glassShift', () => {
  it('uses t(n-1)/n for the exact method', () => {
    expect(glassShift(3, 1.5, 'exact')).toBeCloseTo(1, 10)
    expect(glassShift(2, BK7_INDEX, 'exact')).toBeCloseTo(0.6814, 4)
  })
  it('uses t/3 for the approximation, whatever the index', () => {
    expect(glassShift(2, 1.9, 'third')).toBeCloseTo(0.6667, 4)
  })
  it('is zero for invalid glass', () => {
    expect(glassShift(-1, 1.5, 'exact')).toBe(0)
    expect(glassShift(2, 0.9, 'exact')).toBe(0)
    expect(glassShift(Number.NaN, 1.5, 'third')).toBe(0)
  })
})

describe('analyzeTrain spacing', () => {
  it('keeps reference and assembled length separate', () => {
    const a = analyzeTrain(train())
    expect(a).toMatchObject({ nominalMm: 55, assembledMm: 55, glassShiftMm: 0, requiredMm: 55, deltaMm: 0, status: 'on-nominal' })
  })
  it('adds converging-beam glass to the required length, never to the assembled length', () => {
    const a = analyzeTrain(train({ glass: [glass()] }))
    expect(a).toMatchObject({ glassShiftMm: 1, requiredMm: 56, assembledMm: 55, deltaMm: -1, status: 'in-bracket' })
  })
  it('sums several pieces of glass and ignores one that is switched off', () => {
    const a = analyzeTrain(train({ glass: [glass(), glass({ uid: 'g2', thicknessMm: 1.5, host: 'cam' }), glass({ uid: 'g3', enabled: false })] }))
    expect(a.glassShiftMm).toBe(1.5)
  })
  it('gives no spacing shift and warns when glass sits ahead of the corrector', () => {
    const t = train({ glass: [glass({ host: 'ahead' })] })
    expect(analyzeTrain(t).glassShiftMm).toBe(0)
    expect(codes(t)).toContain('glass-ahead')
  })
  it('does not warn about glass ahead of the corrector when it is switched off', () => {
    expect(codes(train({ glass: [glass({ host: 'ahead', enabled: false })] }))).not.toContain('glass-ahead')
  })
  it('subtracts the seat offset from the space the parts must fill', () => {
    const t = train()
    t.corrector.seatOffsetMm = 0.4
    expect(analyzeTrain(t)).toMatchObject({ requiredMm: 54.6, deltaMm: 0.4 })
  })
  it('refuses to total a train with an unknown length', () => {
    const t = train()
    t.parts[1].specMm = null
    const a = analyzeTrain(t)
    expect(a).toMatchObject({ assembledMm: null, deltaMm: null, status: 'incomplete', knownLengthMm: 34 })
    expect(a.findings.map((f) => f.code)).toContain('length-missing')
  })
  it('refuses a difference when the nominal is unknown', () => {
    const t = train()
    t.corrector.nominalMm = null
    expect(analyzeTrain(t)).toMatchObject({ requiredMm: null, deltaMm: null, assembledMm: 55, status: 'incomplete' })
  })
  it('does not leak floating-point noise', () => {
    const t = train()
    t.parts[0].specMm = 16.6
    expect(analyzeTrain(t).deltaMm).toBe(0.1)
  })
})

describe('caliper readings', () => {
  it('uses the measured length on the measured basis and reports the discrepancy', () => {
    const t = train()
    t.parts[1].measuredMm = 20.8
    const a = analyzeTrain(t)
    expect(a.assembledMm).toBe(54.8)
    expect(a.discrepancies).toEqual([{ uid: 'drawer', name: 'drawer', specMm: 21, measuredMm: 20.8, differenceMm: -0.2 }])
    expect(a.discrepancyTotalMm).toBe(-0.2)
  })
  it('keeps published lengths on the spec basis but still reports the discrepancy', () => {
    const t = train({ basis: 'spec' })
    t.parts[1].measuredMm = 20.8
    expect(analyzeTrain(t)).toMatchObject({ assembledMm: 55, discrepancyTotalMm: -0.2 })
  })
  it('flags a discrepancy large enough to suggest a measuring mistake', () => {
    const t = train()
    t.parts[1].measuredMm = 25
    expect(codes(t)).toContain('caliper-suspect')
  })
  it('treats a measured unverified part as settled', () => {
    const t = train()
    t.parts[1].evidence = 'retailer'
    expect(analyzeTrain(t).unverified).toContain('drawer')
    t.parts[1].measuredMm = 21
    expect(analyzeTrain(t).unverified).not.toContain('drawer')
  })
})

describe('checkJoint', () => {
  const r = (a: Port, b: Port) => checkJoint(a, b)
  it.each([
    [port('M48', 'male'), port('M48', 'female'), 'ok'],
    [port('M48', 'male'), port('M42', 'female'), 'thread-mismatch'],
    [port('M48', 'male'), port('M48', 'male'), 'gender-clash'],
    [port('M48', null), port('M48', 'female'), 'unverified'],
    [port(null, null), port('M48', 'female'), 'unverified'],
    [port('BOLT', null), port('BOLT', null), 'ok'],
    [port('BOLT', null), port('M54', 'female'), 'thread-mismatch'],
    [port('M54', null), port('M48', 'female'), 'thread-mismatch'],
  ] as const)('%o to %o is %s', (a, b, want) => {
    expect(r(a, b)).toBe(want)
  })
  it('looks straight through shims, which have no thread', () => {
    const t = train()
    t.parts.splice(1, 0, part({ uid: 'shim', kind: 'shim', specMm: 0.5, front: port(null, null), rear: port(null, null) }))
    const a = analyzeTrain(t)
    expect(a.joints).toHaveLength(3)
    expect(a.joints.every((j) => j.result === 'ok')).toBe(true)
  })
})

describe('sanity findings', () => {
  it('warns when a tilt plate is counted twice', () => {
    const t = train()
    t.parts[2].includesTiltPlate = true
    t.parts.splice(2, 0, part({ uid: 'tilt', kind: 'tilt', specMm: 5 }))
    expect(codes(t)).toContain('tilt-double-count')
  })
  it('warns when the guider pick-off sits behind the filter', () => {
    const t = train({ glass: [glass()] })
    t.parts.splice(2, 0, part({ uid: 'oag', kind: 'oag', specMm: 16.5 }))
    expect(codes(t)).toContain('oag-behind-filter')
  })
  it('reports published figures that disagree, until the part is measured', () => {
    const t = train()
    t.parts[1].publishedRangeMm = [20, 21]
    expect(codes(t)).toContain('published-range')
    t.parts[1].measuredMm = 21
    expect(codes(t)).not.toContain('published-range')
  })
})

describe('status', () => {
  const at = (mm: number) => {
    const t = train()
    t.parts[0].specMm = 16.5 + mm
    return analyzeTrain(t).status
  }
  it.each([[0.1, 'on-nominal'], [-0.1, 'on-nominal'], [0.5, 'in-bracket'], [-1, 'in-bracket'], [1.01, 'long'], [-1.01, 'short']] as const)('%d mm is %s', (d, s) => {
    expect(at(d)).toBe(s)
  })
})

describe('decomposeSpacing', () => {
  it('finds the fewest rings, largest first', () => {
    expect(decomposeSpacing(5.7)).toEqual({ pieces: [5, 0.5, 0.2], totalMm: 5.7, residualMm: 0 })
    expect(decomposeSpacing(4)).toEqual({ pieces: [2, 2], totalMm: 4, residualMm: 0 })
  })
  it('rounds to the thinnest shim and states the residual', () => {
    expect(decomposeSpacing(0.68)).toEqual({ pieces: [0.5, 0.2], totalMm: 0.7, residualMm: -0.02 })
  })
  it('returns nothing below half a shim', () => {
    expect(decomposeSpacing(0.04)).toEqual({ pieces: [], totalMm: 0, residualMm: 0.04 })
  })
})

describe('correction', () => {
  it('adds rings to a short train', () => {
    expect(analyzeTrain(train({ glass: [glass()] })).correction).toMatchObject({ action: 'add', amountMm: 1, stack: { pieces: [1] } })
  })
  it('rebuilds the spacer stack of a long train', () => {
    const t = train()
    t.parts[0].specMm = 20
    expect(analyzeTrain(t).correction).toMatchObject({ action: 'rebuild', amountMm: 3.5, spacersNowMm: 20, spacersTargetMm: 16.5, stack: { pieces: [15, 1, 0.5] } })
  })
  it('says so when the fixed hardware alone is too long', () => {
    const t = train()
    t.parts[2].specMm = 40
    expect(analyzeTrain(t).correction).toMatchObject({ action: 'impossible', overrunMm: 6 })
  })
  it('asks for nothing within half a shim', () => {
    expect(analyzeTrain(train()).correction).toEqual({ action: 'none' })
  })
})

describe('bracketMatrix', () => {
  it('covers nominal, 0.25, 0.5 and 1.0 mm on both sides', () => {
    expect(BRACKET_OFFSETS).toEqual([-1, -0.5, -0.25, 0, 0.25, 0.5, 1])
    const rows = bracketMatrix(56, 55)
    expect(rows.map((r) => r.targetMm)).toEqual([55, 55.5, 55.75, 56, 56.25, 56.5, 57])
    expect(rows.map((r) => r.changeMm)).toEqual([0, 0.5, 0.75, 1, 1.25, 1.5, 2])
  })
  it('leaves the change open when the assembled length is unknown', () => {
    expect(bracketMatrix(55, null).every((r) => r.changeMm === null)).toBe(true)
  })
})

describe('spacingChange', () => {
  it('adds rings to lengthen', () => {
    expect(spacingChange(train(), 0.7)).toMatchObject({ action: 'add', stack: { pieces: [0.5, 0.2] } })
  })
  it('shortens by rebuilding the spacers already in the train', () => {
    expect(spacingChange(train(), -0.5)).toMatchObject({ action: 'rebuild', spacersNowMm: 16.5, spacersTargetMm: 16 })
  })
  it('says so when there is not enough spacer to take out', () => {
    expect(spacingChange(train(), -20)).toMatchObject({ action: 'impossible' })
  })
})

describe('maker tolerance', () => {
  const at = (nominalMm: number, toleranceMm: number | null) => analyzeTrain(train({ corrector: { ...train().corrector, nominalMm, toleranceMm } })).withinTolerance
  it('is met, missed or unstated', () => {
    expect([at(55.6, 2), at(58, 2), at(55.6, null)]).toEqual([true, false, null])
  })
})

describe('unverified figures', () => {
  const typed = (specMm: number | null) => train({ parts: [part({ uid: 'cam', kind: 'camera', specMm, evidence: 'user' })] })
  it('trusts a length the user typed in', () => {
    expect(analyzeTrain(typed(17.5)).unverified).not.toContain('cam')
  })
  it('still flags a part with no length', () => {
    expect(analyzeTrain(typed(null)).unverified).toContain('cam')
  })
  it('trusts a working distance the user typed in', () => {
    expect(analyzeTrain(train({ corrector: { ...train().corrector, evidence: 'user' } })).unverified).not.toContain('corrector')
  })
})

describe('compareHolder', () => {
  it('shows what swapping a wheel for a drawer does to the difference', () => {
    expect(compareHolder(train(), 'drawer', 20)).toEqual({ changeMm: -1, deltaMm: -1 })
  })
  it('is unknown when the alternative has no length', () => {
    expect(compareHolder(train(), 'drawer', null)).toEqual({ changeMm: null, deltaMm: null })
  })
})
