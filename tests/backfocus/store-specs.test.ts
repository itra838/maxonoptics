import { describe, expect, it } from 'vitest'
import { analyzeTrain } from '@/lib/astronomy/backfocus'
import { resolveTrain, starterState } from '@/lib/backfocus/catalog'
import { decodeTrain, encodeTrain } from '@/lib/backfocus/permalink'
import { applySpec, fitOf, searchSpecs, toStoreSpec, type StoreSpec } from '@/lib/backfocus/store-specs'
import type { Product } from '@/lib/commerce'

// Test products only. None of these figures describe a real item.
const product = (o: Partial<Pick<Product, 'handle' | 'title' | 'vendor' | 'productType' | 'optics'>>) =>
  ({ handle: 'test-item', title: 'Test Item', vendor: 'Testco', productType: 'Accessory', optics: {}, ...o }) as Product
const spec = (o: Parameters<typeof product>[0]) => toStoreSpec(product(o))!
const camera = (thread: string | null, mm?: number) =>
  spec({ handle: `cam-${thread}`, title: `Test Camera ${thread}`, productType: 'Camera', optics: { camera_type: 'Mono', flange_distance_mm: mm, ...(thread ? { thread_interface: [thread] } : {}) } })

describe('toStoreSpec', () => {
  it('sorts products by the place they take in the train', () => {
    expect(camera('M42', 17.5)).toMatchObject({ kind: 'camera', lengthMm: 17.5, threads: ['M42'] })
    expect(spec({ optics: { filter_thickness_mm: 2 } })).toMatchObject({ kind: 'filter', lengthMm: 2 })
    expect(spec({ optics: { backfocus_required_mm: '55 mm' } })).toMatchObject({ kind: 'corrector', lengthMm: 55 })
    expect(spec({ handle: 'zwo-gen2-magnetic-filter-drawer', optics: {} })).toMatchObject({ kind: 'drawer' })
    expect(spec({ productType: 'Adapter', optics: { thread_interface: ['M48x0.75', 'M42'] } })).toMatchObject({ kind: 'adapter', lengthMm: null, threads: ['M48', 'M42'] })
  })
  it.each([
    ['Extension Tube', 'spacer'], ['Adapter', 'adapter'], ['Off-Axis Guider', 'oag'], ['Filter Wheel', 'wheel'], ['Filter Drawer', 'drawer'],
    ['Camera Rotator', 'rotator'], ['Tilt Plate', 'tilt'], ['Shim', 'shim'], ['Accessory', 'adapter'],
  ] as const)('reads the listed length of a %s', (productType, kind) => {
    expect(spec({ productType, optics: { optical_path_length_mm: 16.5 } })).toMatchObject({ kind, lengthMm: 16.5 })
  })
  it('ignores a length that cannot be real', () => {
    expect(spec({ productType: 'Adapter', optics: { optical_path_length_mm: -3 } }).lengthMm).toBeNull()
  })
  it('leaves out products that have no place in the train', () => {
    expect(toStoreSpec(product({ productType: 'Mount' }))).toBeNull()
    expect(toStoreSpec(product({ productType: 'Telescope', optics: { backfocus_required_mm: 'Built-In' } }))).toBeNull()
  })
  it('never turns an unreadable figure into a number', () => {
    expect(spec({ optics: { backfocus_required_mm: '55 to 57' } }).lengthMm).toBeNull()
  })
})

describe('fitOf', () => {
  // The color example ends in M42 ahead of its camera.
  const s = starterState('color')
  it('compares threads with the part it would screw onto', () => {
    expect([camera('M42'), camera('M54'), camera(null)].map((c) => fitOf(c, s))).toEqual(['match', 'mismatch', 'unknown'])
  })
  it('does not judge filters by train threads', () => {
    expect(fitOf(spec({ optics: { filter_thickness_mm: 2, thread_interface: ['M48'] } }), s)).toBe('unknown')
  })
})

describe('applySpec', () => {
  it('swaps the camera in place and carries the figure through a link', () => {
    const s = starterState('color')
    const next = applySpec(s, camera('M42', 12.5))
    expect(next.slots.map((x) => x.uid)).toEqual(s.slots.map((x) => x.uid))
    const back = decodeTrain(encodeTrain(next))!
    expect(back.issues).toEqual([])
    expect(resolveTrain(back.state).parts.at(-1)).toMatchObject({ name: 'Test Camera M42', specMm: 12.5, front: { thread: 'M42', gender: null } })
  })
  it('swaps the corrector', () => {
    const next = applySpec(starterState('color'), spec({ title: 'Test Flattener', optics: { backfocus_required_mm: '66', thread_interface: ['M54'] } }))
    expect(resolveTrain(next).corrector).toMatchObject({ name: 'Test Flattener', nominalMm: 66, rear: { thread: 'M54' } })
  })
  it('replaces the filter instead of stacking a second one', () => {
    const next = applySpec(starterState('color'), spec({ title: 'Test Filter', optics: { filter_thickness_mm: 3 } }))
    expect(resolveTrain(next).glass).toMatchObject([{ name: 'Test Filter', thicknessMm: 3 }])
  })
  it('replaces a drawer but adds an adapter', () => {
    const s = starterState('color')
    expect(applySpec(s, spec({ handle: 'zwo-gen2-magnetic-filter-drawer' })).slots).toHaveLength(s.slots.length)
    expect(applySpec(s, spec({ productType: 'Adapter' })).slots).toHaveLength(s.slots.length + 1)
  })
  it('adds a spacer at its listed length', () => {
    const s = starterState('color')
    const before = analyzeTrain(resolveTrain(s)).assembledMm!
    const next = applySpec(s, spec({ productType: 'Spacer', optics: { optical_path_length_mm: 7.5, thread_interface: ['M42'] } }))
    expect(analyzeTrain(resolveTrain(next)).assembledMm).toBe(before + 7.5)
  })
  it('reports a missing length as unknown, never zero', () => {
    expect(analyzeTrain(resolveTrain(applySpec(starterState('color'), camera('M42')))).deltaMm).toBeNull()
  })
})

describe('searchSpecs', () => {
  const s = starterState('color')
  const many: StoreSpec[] = Array.from({ length: 900 }, (_, i) => camera(i % 3 ? 'M54' : 'M42', 10 + (i % 7))).map((c, i) => ({ ...c, handle: `cam-${i}`, title: `Test Camera ${String(i).padStart(3, '0')}` }))
  it('finds products by any words, in any order', () => {
    expect(searchSpecs(many, s, { query: '042 testco' }).map((r) => r.title)).toEqual(['Test Camera 042'])
  })
  it('puts matching threads first and can hide the rest', () => {
    expect(fitOf(searchSpecs(many, s, {})[299], s)).toBe('match')
    expect(searchSpecs(many, s, { fitsOnly: true })).toHaveLength(300)
    expect(searchSpecs(many, s, { kind: 'filter' })).toHaveLength(0)
  })
})
