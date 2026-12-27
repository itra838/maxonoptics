import { describe, expect, it } from 'vitest'
import { createCommerce } from '@/lib/commerce'
import { check, checkRig, spacing, worst } from '@/lib/store/fit'
import { readListing, toItem, type StoreItem } from '@/lib/store/item'
import { buildSetups, SETUPS } from '@/lib/store/setups'
import { inTheBox } from '@/lib/store/box'
import { completeSetup, fitMatrix, fitSheet, spacersFor } from '@/lib/store/sheet'

const load = async (placeholders: string) => (await createCommerce({ NEXT_PUBLIC_PLACEHOLDER_PRODUCTS: placeholders }).getProducts()).map(toItem)
const all = await load('on')
const real = await load('off')
const get = (h: string): StoreItem => {
  const i = all.find((x) => x.handle === h)
  if (!i) throw new Error(h)
  return i
}
const fit = (a: string, b: string) => check(get(a), get(b))?.fit

describe('fit engine', () => {
  it('is symmetric for every pair', () => {
    for (const a of all) for (const b of all) expect(check(a, b)).toEqual(check(b, a))
  })
  it('never clears a solar wedge for anything but a small enough plain refractor', () => {
    for (const w of all.filter((i) => i.kind === 'wedge')) for (const o of all) {
      const v = check(w, o)
      if (v?.fit !== 'fits') continue
      expect(o.x.design, o.handle).toBe('refractor')
      expect(o.o.aperture_mm!).toBeLessThanOrEqual(w.o.max_refractor_aperture_mm!)
    }
    expect(fit('osterfell-herschel-wedge-2in', 'tarnfield-classic-8in-dobsonian')).toBe('no')
    expect(fit('baader-mark-ii-2in-cool-ceramic-herschel-photo', 'askar-71f-quadruplet')).toBe('unknown')
  })
  it('checks load, dovetail and design', () => {
    expect(fit('velmora-vt-130-f-7-apo-triplet', 'drexmoor-eq3-manual-equatorial-mount')).toBe('no')
    expect(fit('velmora-vt-102-f-7-apo-triplet', 'drexmoor-eq5-goto-equatorial-mount')).toBe('needs')
    expect(fit('askar-71f-quadruplet', 'zwo-am5n-tc40-tripod')).toBe('fits')
    expect(fit('apertura-ad8-dobsonian', 'zwo-am5n-tc40-tripod')).toBe('no')
  })
  it('checks sensors, filters and spacing', () => {
    expect(fit('quorvane-q455c-pro-full-frame-color-camera', 'velmora-0-8-reducer-flattener')).toBe('no')
    expect(fit('quorvane-q571m-pro-cooled-mono-camera', 'lumenwick-duoband-4-nm-filter')).toBe('no')
    expect(fit('velmora-1-0-field-flattener', 'velmora-quad-76-f-4-5-petzval-astrograph')).toBe('no')
    const s = spacing(['velmora-1-0-field-flattener', 'brackwater-magnetic-filter-drawer-m48', 'brackwater-m42-spacer-16-5-mm', 'quorvane-q585c-pro-cooled-color-camera'].map(get))
    expect(s).toMatchObject({ target: 55, total: 55, gap: 0 })
  })
  it('lets a flattener in the rig settle the camera and telescope', () => {
    const rig = ['velmora-ved-72-f-6-ed-doublet', 'velmora-1-0-field-flattener'].map(get)
    expect(checkRig(get('quorvane-q585c-pro-cooled-color-camera'), rig).find((c) => c.part.kind === 'scope')?.verdict.fit).toBe('fits')
    expect(worst([])).toBeNull()
  })
  it('gives a reason with every verdict', () => {
    for (const a of all) for (const b of all) { const v = check(a, b); if (v) expect(v.why, `${a.handle} ${b.handle}`).not.toMatch(/undefined|NaN|Infinity/) }
  })
})

describe('product pages', () => {
  it('writes a sheet and matrix with no broken values', () => {
    for (const i of all) {
      const text = JSON.stringify([fitSheet(i, all), fitMatrix(i, all), completeSetup(i, all)])
      expect(text, i.handle).not.toMatch(/undefined|NaN|Infinity/)
    }
  })
  it('recommends only parts that do not conflict, and never mixes real and placeholder products', () => {
    for (const i of all) for (const p of completeSetup(i, all)) {
      const o = get(p.handle)
      expect(o.placeholder).toBe(i.placeholder)
      expect(check(i, o)?.fit, `${i.handle} + ${o.handle}`).not.toBe('no')
    }
  })
  it('finds spacers', () => {
    expect(spacersFor(16.5, 'M42', all).left).toBe(0)
    expect(spacersFor(26.5, 'M42', all).items).toHaveLength(2)
  })
  it('reads description sections', () => {
    expect(readListing('<p>Hi &amp; bye</p><h3>Specifications</h3><ul><li>A: 1</li><li>Safety: careful</li></ul><h3>In the box</h3><ul><li>X</li></ul>'))
      .toEqual({ intro: 'Hi & bye', features: [], specs: [{ label: 'A', value: '1' }], box: ['X'], safety: 'careful' })
  })
})

describe('setups', () => {
  it('has every part in the catalogue and no part that conflicts', () => {
    const setups = buildSetups(all)
    expect(setups).toHaveLength(SETUPS.length)
    for (const s of setups) {
      expect(s.facts.length, `${s.slug} explains itself`).toBeGreaterThan(1)
      for (const a of s.parts) for (const b of s.parts) expect(a !== b && inTheBox(a.item, b.item), `${s.slug}: ${b.item.title} is already in the box of ${a.item.title}`).toBe(false)
      for (const f of s.facts) expect(['fits', 'unknown'], `${s.slug}: ${f.label} ${f.why}`).toContain(f.fit)
      for (const a of s.parts) for (const b of s.parts) expect(check(a.item, b.item)?.fit, `${s.slug}: ${a.item.handle} + ${b.item.handle}`).not.toBe('no')
    }
  })
  it('shows only placeholder setups by default, all of them ready to order or waiting on stock', () => {
    const setups = buildSetups(all.filter((i) => i.placeholder))
    expect(setups.length).toBeGreaterThanOrEqual(8)
    for (const s of setups) expect(s.canBuy, s.slug).toBe(true)
  })
  it('hides placeholder setups when placeholders are off', () => {
    expect(real.every((i) => !i.placeholder)).toBe(true)
    expect(buildSetups(real).length).toBeGreaterThan(0)
    for (const s of buildSetups(real)) expect(s.parts.every((p) => !p.item.placeholder)).toBe(true)
  })
})

describe('what is already in the box', () => {
  const picks = (h: string) => completeSetup(get(h), all)
  const kinds = (h: string) => picks(h).map((p) => get(p.handle).kind)
  it('is never suggested again', () => {
    for (const i of all) for (const p of completeSetup(i, all)) expect(inTheBox(i, get(p.handle)), `${i.handle} + ${p.handle}`).toBe(false)
    expect(picks('quorvane-q585c-pro-cooled-color-camera').map((p) => p.handle)).not.toContain('brackwater-m42-spacer-16-5-mm')
    expect(picks('tarnfield-classic-10in-dobsonian').map((p) => p.handle)).not.toContain('tarnfield-laser-collimator-1-25in')
    expect(kinds('tarnfield-classic-8in-dobsonian')).not.toContain('finder')
    expect(picks('velmora-scout-60-smart-telescope').map((p) => p.handle)).not.toContain('brackwater-padded-telescope-case')
    expect(kinds('drexmoor-pocket-tracker-t1')).not.toContain('power')
    expect(picks('drexmoor-tracker-t2-goto').find((p) => get(p.handle).tags.includes('power-supply'))?.need).toBe(false)
    expect(kinds('velmora-starter-80-f-5-refractor')).not.toContain('mount')
  })
  it('still names what is missing', () => {
    expect(kinds('quorvane-q585c-pro-cooled-color-camera')).toEqual(['power', 'drawer', 'filter'])
    expect(kinds('velmora-ved-72-f-6-ed-doublet')).toContain('mount')
  })
  it('offers an eyepiece the box does not have, that fits the focuser', () => {
    const p = picks('tarnfield-tabletop-114-dobsonian').find((x) => get(x.handle).kind === 'eyepiece')!
    expect(p.variantTitle).not.toMatch(/2"/)
    expect(p.why).toBe('A view between the 25 mm and 10 mm eyepieces in the box.')
  })
  it('fills the spacing with the camera\'s own rings before anything else', () => {
    const parts = ['velmora-1-0-field-flattener', 'brackwater-magnetic-filter-drawer-m48', 'quorvane-q585c-pro-cooled-color-camera'].map(get)
    expect(spacing(parts)).toMatchObject({ total: 55, gap: 0 })
    expect(spacing(parts)!.parts.map((p) => p.title)).toContain('16.5 mm ring from the camera\'s box')
  })
  it('never offers a size that does not fit', () => {
    expect(picks('tarnfield-astrograph-6in-f-4-newtonian').map((p) => p.handle)).not.toContain('brackwater-bahtinov-focusing-mask')
  })
})
