import { describe, expect, it } from 'vitest'
import { createCommerce } from '@/lib/commerce'
import { DEFAULT_DRAFT, draftFromHardware, hardwareFromDraft } from '@/lib/sky-planner/hardware'
import { check } from '@/lib/store/fit'
import { toItem } from '@/lib/store/item'
import { hardwareFromItems, rigFromHardware } from '@/lib/suite/gear-link'
import { tubeOf } from '@/lib/suggest/sky'
import { gearKind } from '@/lib/sky-planner/gear-kind'

const all = (await createCommerce({}).getProducts()).map(toItem)
const get = (h: string) => all.find((i) => i.handle === h)!

describe('Sky Explorer gear in My rig', () => {
  it('becomes a telescope and an eyepiece the fit engine can check', () => {
    const r = rigFromHardware(hardwareFromDraft(DEFAULT_DRAFT), all)
    expect(r.own.map((o) => [o.kind, o.title])).toEqual([['scope', '8-inch Dobsonian'], ['eyepiece', '25 mm eyepiece']])
    expect(check(get('drexmoor-harmonic-h10'), r.own[0])?.fit).toBe('no')
    expect(rigFromHardware(hardwareFromDraft(DEFAULT_DRAFT), all, r.own)).toMatchObject({ own: [], handles: [] })
  })
  it('brings a cooled camera, but not a camera or lens the store cannot check', () => {
    const cooled = rigFromHardware(hardwareFromDraft({ ...DEFAULT_DRAFT, kind: 'imaging', telescopeId: 'frac-72', cameraId: 'mono-apsc' }), all)
    expect(cooled.own.map((o) => o.kind)).toEqual(['scope', 'camera'])
    expect(check(cooled.own[1], get('lumenwick-duoband-4-nm-filter'))?.fit).toBe('no')
    expect(rigFromHardware(hardwareFromDraft({ ...DEFAULT_DRAFT, kind: 'imaging', telescopeId: 'frac-72', cameraId: 'dslr-apsc' }), all)).toMatchObject({ own: [{ kind: 'scope' }], left: expect.stringContaining('camera') })
    expect(rigFromHardware(hardwareFromDraft({ ...DEFAULT_DRAFT, kind: 'imaging', telescopeId: 'lens-135' }), all).own).toEqual([])
    expect(rigFromHardware(hardwareFromDraft({ ...DEFAULT_DRAFT, kind: 'none' }), all).own).toEqual([])
  })
})

describe('store gear in Sky Explorer', () => {
  it('plans with every telescope on sale, and keeps knowing what kind it is', () => {
    for (const i of all.filter((x) => x.kind === 'scope' || x.kind === 'smart')) {
      const h = hardwareFromItems([i])!
      expect(h, i.handle).not.toBeNull()
      expect(h.focalLengthMm).toBeGreaterThan(100)
      expect(JSON.stringify(h), i.handle).not.toMatch(/null,"apertureMm"|NaN/)
      if (i.kind === 'smart') expect(gearKind(h)).toEqual(gearKind(hardwareFromDraft({ ...DEFAULT_DRAFT, kind: 'imaging', telescopeId: 'smart-50' })))
    }
    expect(tubeOf(hardwareFromItems([get('tarnfield-classic-8in-dobsonian')])!)).toBe('mirror')
    expect(tubeOf(hardwareFromItems([get('velmora-quad-55-f-4-6-petzval-astrograph')])!)).toBe('flat')
  })
  it('uses the camera, the reducer and the eyepiece in the box', () => {
    const h = hardwareFromItems(['velmora-ved-80-f-7-ed-doublet', 'velmora-0-8-reducer-flattener', 'quorvane-q571m-pro-cooled-mono-camera'].map(get))!
    expect(h).toMatchObject({ mode: 'imaging', focalLengthMm: Math.round(get('velmora-ved-80-f-7-ed-doublet').o.focal_length_mm! * 0.8), cameraId: 'mono-store', pixelUm: 3.76 })
    expect(h.sensorWidthPx).toBeGreaterThan(6000)
    expect(hardwareFromItems([get('tarnfield-classic-8in-dobsonian')])).toMatchObject({ mode: 'visual', eyepieceFocalMm: 30 })
    expect(hardwareFromItems([get('drexmoor-harmonic-h10')])).toBeNull()
  })
  it('comes back to My rig as the same products', () => {
    const items = ['velmora-ved-72-f-6-ed-doublet', 'quorvane-q585c-pro-cooled-color-camera'].map(get)
    expect(rigFromHardware(hardwareFromItems(items)!, all)).toMatchObject({ handles: expect.arrayContaining(items.map((i) => i.handle)), own: [] })
  })
  it('stays whole when the gear form is opened and closed, and changes when a number does', () => {
    const h = hardwareFromItems([get('tarnfield-classic-8in-dobsonian')])!
    const d = draftFromHardware(h)
    expect(hardwareFromDraft(d)).toEqual(h)
    expect(hardwareFromDraft({ ...d, apertureMm: 150 })).toMatchObject({ telescopeId: null, apertureMm: 150 })
  })
  it('does not add the eyepiece that came in the box', () => {
    const dob = all.find((i) => i.handle === 'tarnfield-classic-8in-dobsonian')!
    expect(rigFromHardware(hardwareFromItems([dob])!, all)).toMatchObject({ handles: [dob.handle], own: [] })
  })
})
