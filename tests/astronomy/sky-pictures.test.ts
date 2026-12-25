import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BODY_PHOTO, RING_PHOTO_HD } from '@/lib/astronomy/body-photos'
import { CUTOUT, cutout, cutoutUrl } from '@/lib/astronomy/object-photo'
import { defaultSurvey, SURVEYS } from '@/lib/sky-planner/aladin'
import { FAINT_LIMIT, parsePatch, patchesFor, patchesIn, patchOf } from '@/lib/sky-planner/faint-stars'
import { projector, vecOf } from '@/lib/sky-planner/sky-camera'

const patch = (id: string) => {
  const b = readFileSync(`public/stars/${id}.bin`)
  return parsePatch(id, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
}

describe('faint stars for the chart', () => {
  it('has a file for every patch of the sky, and no others', () => {
    const want = Array.from({ length: 18 }, (_, b) => Array.from({ length: patchesIn(b) }, (_, c) => `${b}-${c}.bin`)).flat()
    expect(readdirSync('public/stars').sort()).toEqual(want.sort())
  })

  it('puts the stars where their patch says, down to the stated limit', () => {
    for (const [ra, dec] of [[351.2, 61.6], [0, 89.5], [84, -69], [266, -29]]) {
      const id = patchOf(ra, dec)
      const stars = patch(id)
      expect(stars.length).toBeGreaterThan(100)
      for (const s of stars.slice(0, 200)) {
        const sky = [(Math.atan2(s.v[1], s.v[0]) * 180) / Math.PI, (Math.asin(s.v[2]) * 180) / Math.PI] as const
        expect(patchOf(sky[0], sky[1])).toBe(id)
        expect(s.mag).toBeLessThanOrEqual(FAINT_LIMIT + 0.05)
      }
    }
  })

  it('fills a one-degree view of M52 with stars', () => {
    const p = projector({ ra: 351.2, dec: 61.59, span: 0.9 }, 800, 600, false)
    const seen = patchesFor({ ra: 351.2, dec: 61.59, span: 0.9 }, 800, 600).flatMap(patch).filter((s) => {
      const q = p.px(s.v)
      return q && q[0] > 0 && q[0] < 800 && q[1] > 0 && q[1] < 600
    })
    expect(seen.length).toBeGreaterThan(5)
  })

  it('finds the patches on both sides of RA 0 and at the pole', () => {
    const near = patchesFor({ ra: 0, dec: 5, span: 6 }, 800, 600)
    expect(near).toContain(patchOf(359, 5))
    expect(near).toContain(patchOf(1, 5))
    expect(patchesFor({ ra: 10, dec: 90, span: 10 }, 800, 600)).toHaveLength(patchesIn(17))
    expect(vecOf(0, 90)[2]).toBeCloseTo(1)
  })
})

describe('which sky survey a target opens with', () => {
  const pick = (dec: number, type: string, sizeDeg: number, frameDeg = 1.5) => defaultSurvey(dec, { type, sizeDeg, frameDeg })
  it('uses DSS2 only where Pan-STARRS is worse or has no pictures', () => {
    expect(pick(41, 'galaxy', 3)).toBe('dss')
    expect(pick(-5, 'emission', 1)).toBe('dss')
    // A cluster in a wide frame drowned in Pan-STARRS's grain of faint stars (M52); close up it is sharper.
    expect(pick(61, 'open-cluster', 0.2)).toBe('dss')
    expect(pick(61, 'open-cluster', 0.05, 0.1)).toBe('panstarrs')
    expect(pick(33, 'planetary', 0.03)).toBe('panstarrs')
    expect(pick(20, 'galaxy', 0.05, 0.1)).toBe('panstarrs')
    expect(pick(20, 'galaxy', 0.05)).toBe('dss')
    expect(pick(-47, 'globular', 0.6)).toBe('dss')
    // Too bright for Pan-STARRS: the Cat's Eye and Albireo came out as orange and black blots.
    expect(defaultSurvey(66, { type: 'planetary', sizeDeg: 0.4 / 60, frameDeg: 1.5, mag: 8.1 })).toBe('dss')
    expect(defaultSurvey(28, { type: 'double-star', sizeDeg: 0.01, frameDeg: 1.5, mag: 3.1 })).toBe('dss')
  })
  it('asks for a cutout that covers the object and names the chosen survey', () => {
    const u = new URL(cutoutUrl(0.712, 41.27, 3, 'galaxy'))
    expect(u.searchParams.get('hips')).toBe(SURVEYS.dss.id)
    expect(cutout(0.712, 41.27, 3, 'galaxy').credit).toContain('Digitized Sky Survey')
    expect(Number(u.searchParams.get('fov'))).toBeCloseTo(3 * CUTOUT)
    expect(Number(u.searchParams.get('ra'))).toBeCloseTo(10.68)
  })
})

it('has every large planet photo it points to', () => {
  for (const f of [...Object.values(BODY_PHOTO).map((b) => b.hd), RING_PHOTO_HD]) expect(existsSync(`public${f}`), f).toBe(true)
})
