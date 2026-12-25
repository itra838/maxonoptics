import { describe, expect, it } from 'vitest'
import { fitSpan, fieldAcross, holdUnder, maxSpan, outline, projector, ring, turn } from '@/lib/sky-planner/sky-camera'
import { frameCorners } from '@/lib/astronomy/visibility'
import { computeOptics } from '@/lib/astronomy/optics'
import { frameOptions, withBarlow, withScope } from '@/lib/astronomy/framing'
import type { Hardware } from '@/lib/astronomy/types'

const W = 800
const H = 600

describe('sky camera', () => {
  it('turns pixels back into the same sky position at every zoom, on both backgrounds', () => {
    for (const globe of [true, false])
      for (const span of [0.005, 0.5, 20, 75, 110, 150])
        for (const dec of [-80, 0, 41])
          for (const [x, y] of [[400, 300], [120, 90], [700, 500]]) {
            const p = projector({ ra: 359.9, dec, span }, W, H, globe)
            const s = p.sky(x, y)
            if (!s) continue
            const q = p.at(s[0], s[1])
            if (!q) continue // beyond the drawn edge
            expect(Math.hypot(q[0] - x, q[1] - y)).toBeLessThan(0.01)
          }
  })

  it('puts north up and east left', () => {
    const p = projector({ ra: 10, dec: 20, span: 2 }, W, H, true)
    expect(p.at(10, 20.5)![1]).toBeLessThan(300)
    expect(p.at(10.5, 20)![0]).toBeLessThan(400)
  })

  it('hides the far side of the globe', () => {
    const p = projector({ ra: 0, dec: 0, span: 150 }, W, H, true)
    expect(p.at(180, 0)).toBeNull()
    expect(p.sky(2, 2)).toBeNull()
    expect(fieldAcross(p)).toBeNull()
  })

  it('reports the real field of view', () => {
    expect(fieldAcross(projector({ ra: 80, dec: -5, span: 1 }, W, H, true))!).toBeCloseTo(1, 3)
  })

  it('keeps the grabbed point under the pointer while dragging and zooming, also near the pole', () => {
    for (const dec of [0, 60, 88]) {
      const cam = { ra: 100, dec, span: 5 }
      const p = projector(cam, W, H, true).sky(300, 250)!
      const c = holdUnder({ ...cam, span: 3 }, p, 420, 330, W, H, true)
      const q = projector(c, W, H, true).at(p[0], p[1])!
      expect(Math.hypot(q[0] - 420, q[1] - 330)).toBeLessThan(dec > 80 ? 12 : 1)
    }
  })

  it('fits a frame inside the view with room around it', () => {
    const corners = outline(frameCorners(200, 47, 4.8, 3.2, 30))
    const span = fitSpan(200, 47, corners, W, H, true)
    const p = projector({ ra: 200, dec: 47, span }, W, H, true)
    for (const [r, d] of corners) {
      const [x, y] = p.at(r, d)!
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(W)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(H)
    }
    expect(span).toBeLessThan(12)
    expect(maxSpan(W, H)).toBeGreaterThan(140)
  })

  it('draws a circle of the right size', () => {
    const p = projector({ ra: 30, dec: 80, span: 10 }, W, H, true)
    for (const [r, d] of ring(30, 80, 2, 12)) {
      const [x, y] = p.at(r, d)!
      expect(Math.hypot(x - 400, y - 300)).toBeCloseTo(Math.sin((2 * Math.PI) / 180) * p.k, 3)
    }
    expect(turn(350, 10)).toBeCloseTo(20)
  })
})

describe('Barlow and crop', () => {
  const h = { mode: 'imaging', apertureMm: 203, focalLengthMm: 1200, pixelUm: 3.76, sensorWidthPx: 3008, sensorHeightPx: 3008, eyepieceFocalMm: 25, eyepieceAfovDeg: 50 } as Hardware
  const o = computeOptics(h, 5)

  it('shrinks the field and lengthens the telescope by its power', () => {
    const b = withBarlow(h, o, 3, null)
    if (b.optics.kind !== 'imaging' || o.kind !== 'imaging') throw new Error('imaging')
    expect(b.optics.fovWidthDeg).toBeCloseTo(o.fovWidthDeg / 3, 8)
    expect(b.optics.focalRatio).toBeCloseTo(o.focalRatio * 3, 8)
    expect(b.hardware.focalLengthMm).toBe(3600)
  })

  it('crops to the middle of the sensor without touching the lenses', () => {
    const b = withBarlow(h, o, 1, [640, 480])
    const list = withScope(frameOptions(h, o), b.hardware, b.optics)
    expect(list[0].w * 3600).toBeCloseTo(640 * ((206.265 * 3.76) / 1200), 3)
    expect(list.find((x) => x.id === 'lens-50')).toEqual(frameOptions(h, o).find((x) => x.id === 'lens-50'))
  })

  it('multiplies eyepiece magnification', () => {
    const v = { ...h, mode: 'visual' } as Hardware
    const b = withBarlow(v, computeOptics(v, 5), 2, null)
    expect(b.optics.kind === 'visual' && b.optics.magnification).toBe(96)
  })
})
