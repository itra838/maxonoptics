import { describe, expect, it } from 'vitest'
import { cameraTurn, parseSolvedPhoto } from '@/lib/astronomy/camera-angle'

describe('turning the camera to the planned angle', () => {
  it('goes the short way round, and a half turn counts as none', () => {
    expect(cameraTurn(10, 40, false)).toEqual({ deg: 30, way: 'counterclockwise' })
    expect(cameraTurn(40, 10, false)).toEqual({ deg: 30, way: 'clockwise' })
    expect(cameraTurn(350, 20, false)).toEqual({ deg: 30, way: 'counterclockwise' })
    expect(cameraTurn(5, 175, false)).toEqual({ deg: 10, way: 'clockwise' })
    expect(cameraTurn(200, 20, false).way).toBeNull()
    for (let a = -360; a <= 360; a += 7) for (let b = 0; b < 180; b += 11) expect(cameraTurn(a, b, false).deg).toBeLessThanOrEqual(90)
  })
  it('lands on the planned angle when followed', () => {
    for (const [p, q] of [[12, 170], [271, 33], [359, 91]]) {
      const t = cameraTurn(p, q, false)
      const end = p + (t.way === 'counterclockwise' ? t.deg : -t.deg)
      expect((((end - q) % 180) + 180) % 180).toBeCloseTo(0, 6)
    }
  })
  it('turns the other way in a mirrored view', () => expect(cameraTurn(10, 40, true).way).toBe('clockwise'))
  it('ignores damaged saves', () => {
    expect(parseSolvedPhoto(null)).toBeNull()
    expect(parseSolvedPhoto('{')).toBeNull()
    expect(parseSolvedPhoto('{"ra":1,"dec":"x"}')).toBeNull()
    expect(parseSolvedPhoto(JSON.stringify({ ra: 83, dec: -5, pa: 84.5, w: 1.9, h: 1.3 }))).toMatchObject({ pa: 84.5, mirrored: false, name: '' })
  })
})
