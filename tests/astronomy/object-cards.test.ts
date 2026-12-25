import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { aboutTarget } from '@/lib/astronomy/about'
import { DEEP_SKY } from '@/lib/astronomy/catalog'
import { cutout } from '@/lib/astronomy/object-photo'
import { loadNgcTargets, loadOpenNgc, type NgcObject } from '@/lib/astronomy/openngc'
import type { DeepSkyObject } from '@/lib/astronomy/types'
import { wikiPhotoFits } from '@/lib/astronomy/wiki'
import { SURVEYS } from '@/lib/sky-planner/aladin'

let all: DeepSkyObject[]
let raw: NgcObject[]
beforeAll(async () => {
  vi.stubGlobal('fetch', async () => new Response(readFileSync('public/data/openngc.json', 'utf8')))
  raw = await loadOpenNgc()
  all = [...DEEP_SKY, ...(await loadNgcTargets(DEEP_SKY.map((d) => d.id)))]
})

const apart = (a: { ra: number; dec: number }, b: { ra: number; dec: number }) =>
  Math.hypot((a.ra - b.ra) * 15 * Math.cos((a.dec * Math.PI) / 180), a.dec - b.dec) * 60

describe('every object can show a picture', () => {
  it('has a position, a size to aim at and a survey that covers it', () => {
    expect(all.length).toBeGreaterThan(12000)
    for (const o of all) {
      const u = new URL(cutout(o.ra, o.dec, o.size[0] / 60, o.type, o.mag).url)
      const survey = Object.values(SURVEYS).find((s) => s.id === u.searchParams.get('hips'))!
      expect(o.size[0], o.id).toBeGreaterThan(0)
      expect(o.dec, o.id).toBeGreaterThanOrEqual(survey.minDec)
      const fov = Number(u.searchParams.get('fov'))
      expect(fov, o.id).toBeGreaterThanOrEqual(2.5 / 60 - 1e-4)
      expect(fov * 60, o.id).toBeGreaterThan(o.size[0])
    }
  })

  it('puts the showpieces where the catalogue has them, so they are in the picture', () => {
    // These are one object there but a wider field here (both halves, or the whole cloud).
    const wider = new Set(['NGC 7000', 'IC 5070', 'NGC 6960', 'NGC 2237', 'NGC 869'])
    let seen = 0
    for (const o of DEEP_SKY) {
      const m = raw.find((r) => r.name === o.id || r.other.includes(o.id.replace(/^M/, 'M ')))
      if (!m || wider.has(o.id)) continue
      seen++
      expect(apart(o, m), o.id).toBeLessThan(Math.max(0.1, o.size[0] * 0.09))
    }
    expect(seen).toBeGreaterThan(90)
  })

  it('writes an honest line for objects without an article', () => {
    const o = all.find((d) => d.sizeKnown === false && d.magKnown === false)!
    const text = aboutTarget({ ...o, sizeArcmin: o.size })
    expect(text).toContain('Wikipedia has no article')
    expect(text).not.toMatch(/magnitude|across/)
  })
})

describe('which Wikipedia pictures a card accepts', () => {
  it('refuses maps, negatives and photos of something else', () => {
    expect(wikiPhotoFits('Albireo', '330px-Cygnus_constellation_map.svg.png', 'Albireo')).toBe(false)
    expect(wikiPhotoFits('ngc:NGC 146', 'NGC_146_map.png', 'NGC 146')).toBe(false)
    expect(wikiPhotoFits('ngc:NGC 1761', '960px-N11_legacy_dr10_small_annotated_map.jpg', 'NGC 1761')).toBe(false)
    expect(wikiPhotoFits('M32', '960px-M32_Francione_inverted.jpg', 'Messier 32')).toBe(false)
    expect(wikiPhotoFits('ngc:NGC 3584', '960px-NGC3576.jpg', 'NGC 3576')).toBe(false)
    expect(wikiPhotoFits('NGC 6992', '960px-Veil_Nebula_-_NGC6960.jpg', 'Veil Nebula')).toBe(false)
  })
  it('keeps photos, and maps where a map is right', () => {
    expect(wikiPhotoFits('M52', 'M52atlas.jpg', 'Messier 52')).toBe(true)
    expect(wikiPhotoFits('ngc:NGC 1976', '960px-Orion_Nebula.jpg', 'Orion Nebula')).toBe(true)
    expect(wikiPhotoFits('ngc:NGC 4568', '960px-NGC_4567_%26_4568.png', 'NGC 4567 and NGC 4568')).toBe(true)
    expect(wikiPhotoFits('con:Cas', '960px-Cassiopeia_IAU.svg.png', 'Cassiopeia (constellation)')).toBe(true)
  })
})
