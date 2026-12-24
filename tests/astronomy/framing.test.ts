import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BODY_PHOTO, RING_PHOTO } from '@/lib/astronomy/body-photos'
import { makeObserver } from '@/lib/astronomy/ephemeris'
import { defaultFrame, frameOptions, lensField, moonTooBig, mosaicPanels, rotationLimitSec, solarView } from '@/lib/astronomy/framing'
import { computeOptics } from '@/lib/astronomy/optics'
import { planSubject } from '@/lib/astronomy/plan-subject'
import type { Hardware } from '@/lib/astronomy/types'

const obs = makeObserver(40.015, -105.27)

describe('solarView', () => {
  it('gives the Moon a disk of about half a degree', () => {
    const v = solarView('Moon', new Date('2026-01-15T05:00:00Z'), obs)
    expect(v.diameterArcsec / 60).toBeGreaterThan(29)
    expect(v.diameterArcsec / 60).toBeLessThan(34)
  })
  it('sizes Jupiter near opposition (10 Jan 2026) at about 46″ with its four moons', () => {
    const v = solarView('Jupiter', new Date('2026-01-10T06:00:00Z'), obs)
    expect(v.diameterArcsec).toBeGreaterThan(44)
    expect(v.diameterArcsec).toBeLessThan(48)
    expect(v.moons.map((m) => m.name)).toEqual(['Io', 'Europa', 'Ganymede', 'Callisto'])
    // Callisto never strays more than about 10.5′ from Jupiter
    for (const m of v.moons) expect(Math.hypot(m.dx, m.dy)).toBeLessThan(11 * 60)
  })
  it('has Saturn’s rings close to edge-on around March 2025', () => {
    const v = solarView('Saturn', new Date('2025-03-23T12:00:00Z'), obs)
    expect(Math.abs(v.ringTilt!)).toBeLessThan(1.5)
  })
  it('points the Moon’s bright limb towards the Sun (waxing crescent: lit side west)', () => {
    // 2026-01-21 is two days after new Moon; the Sun is to the west, i.e. PA around 240–300°
    const v = solarView('Moon', new Date('2026-01-21T01:00:00Z'), obs)
    expect(v.phaseFraction).toBeLessThan(0.2)
    expect(v.brightLimbPa).toBeGreaterThan(200)
    expect(v.brightLimbPa).toBeLessThan(320)
  })
})

describe('Moon and planet photos', () => {
  const size = (file: string) => {
    // Extended WebP header: canvas width and height minus one, 24 bits each.
    const b = readFileSync(`public${file}`)
    expect(b.toString('latin1', 12, 16)).toBe('VP8X')
    return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]
  }
  it('has a square, transparent photo, a credit and a source for every body', () => {
    for (const [name, p] of Object.entries(BODY_PHOTO)) {
      const [w, h] = size(p.src)
      expect(w, name).toBe(h)
      expect(p.credit).toMatch(/NASA/)
      expect(p.source).toMatch(/^https:\/\/images\.nasa\.gov\/details\/\w+$/)
    }
    const [w, h] = size(RING_PHOTO)
    expect(w).toBe(h)
  })
  it('gives the tilt of each body’s north pole on the sky', () => {
    // The Moon's axis stays within about 25° of celestial north; Uranus lies on its side.
    for (const day of ['2026-01-05', '2026-04-12', '2026-08-20', '2026-12-24']) expect(Math.abs(solarView('Moon', new Date(`${day}T05:00:00Z`), obs).northPa)).toBeLessThan(26)
    expect(Math.abs(solarView('Uranus', new Date('2026-12-24T05:00:00Z'), obs).northPa)).toBeGreaterThan(60)
  })
  it('says when the Moon truly does not fit, and what would show it all', () => {
    const v = solarView('Moon', new Date('2026-12-24T05:00:00Z'), obs).diameterArcsec // 34′
    expect(moonTooBig(v, { w: 1.5, h: 1.5, circular: false, focalMm: 430 }, 0)).toBeNull()
    const s = moonTooBig(v, { w: 0.319, h: 0.319, circular: false, focalMm: 2032 }, 0)!
    expect(s).toMatch(/really is wider/)
    const mm = Number(/about (\d+) mm/.exec(s)![1])
    expect((0.319 * 2032) / mm).toBeGreaterThan(v / 3600)
    expect(moonTooBig(v, { w: 0.3, h: 0.3, circular: true, focalMm: 1200 }, 6)).toMatch(/eyepiece of about 14 mm/)
  })
})

describe('frames and mosaics', () => {
  const hw: Hardware = { mode: 'imaging', consideringFirstScope: false, telescopeId: null, apertureMm: 72, focalLengthMm: 430, eyepieceId: null, eyepieceFocalMm: 25, eyepieceAfovDeg: 52, cameraId: null, pixelUm: 3.76, sensorWidthPx: 6248, sensorHeightPx: 4176, label: '72 mm' }
  const optics = computeOptics(hw, 3)
  it('offers the telescope, binoculars and lenses on the user’s sensor', () => {
    const o = frameOptions(hw, optics)
    expect(o[0].id).toBe('scope')
    expect(o.some((x) => x.kind === 'binoculars')).toBe(true)
    const l50 = o.find((x) => x.id === 'lens-50')!
    expect(l50.w).toBeCloseTo(lensField(23.49, 50), 1)
    expect(l50.assumed).toBe(false)
  })
  it('opens the Orion constellation with a lens, and a small galaxy with the telescope', () => {
    const o = frameOptions(hw, optics)
    expect(defaultFrame(o, [25, 30]).kind).toBe('lens')
    expect(defaultFrame(o, [0.2, 0.1]).kind).toBe('scope')
  })
  it('makes a 15%-overlap grid that covers the target', () => {
    const p = mosaicPanels(83.8, -5.4, [6, 4], 3.12, 2.09, 0)
    const cols = Math.max(...p.map((x) => x.col))
    const rows = Math.max(...p.map((x) => x.row))
    expect(cols).toBe(3)
    expect(rows).toBe(3)
    expect((cols - 1) * 3.12 * 0.85 + 3.12).toBeGreaterThanOrEqual(6)
  })
  it('limits Jupiter captures to a couple of minutes at fine sampling', () => {
    const s = rotationLimitSec('Jupiter', 46, 0.25)!
    expect(s).toBeGreaterThan(30)
    expect(s).toBeLessThan(180)
  })
})

describe('planSubject', () => {
  it('builds subjects for stars, constellations and asterisms', () => {
    expect(planSubject('star:27989', [])?.name).toBe('Betelgeuse')
    const ori = planSubject('con:Ori', [])!
    expect(ori.extent[0]).toBeGreaterThan(15)
    expect(planSubject('ast:nope', [])).toBeNull()
  })
})

describe('parseCoords', () => {
  it('reads sexagesimal, colon and decimal-degree forms', async () => {
    const { parseCoords } = await import('@/lib/astronomy/coords')
    const a = parseCoords('05h35m17s -05°23′28″')!
    expect(a.ra).toBeCloseTo(5.588, 3)
    expect(a.dec).toBeCloseTo(-5.391, 3)
    const b = parseCoords('5:35:17 -5:23:28')!
    expect(b.ra).toBeCloseTo(a.ra, 4)
    const c = parseCoords('83.822 -5.391')!
    expect(c.ra).toBeCloseTo(5.588, 3)
    const d = parseCoords('RA 00 42 44 +41 16 09')!
    expect(d.ra).toBeCloseTo(0.712, 3)
    expect(d.dec).toBeCloseTo(41.269, 3)
    expect(parseCoords('m42')).toBeNull()
    expect(parseCoords('alpha ori')).toBeNull()
    expect(parseCoords('58 Ori')).toBeNull()
    expect(parseCoords('25h00m +10')).toBeNull()
  })
})

describe('shapes', () => {
  it('fits a tilted galaxy along the camera axes', async () => {
    const { boxAlongCamera } = await import('@/lib/astronomy/framing')
    const { ellipseBox } = await import('@/lib/astronomy/plan-subject')
    // An east–west galaxy (PA 90°) is wide and short
    const [w, h] = ellipseBox(3, 1, 90)
    expect(w).toBeCloseTo(3, 5)
    expect(h).toBeCloseTo(1, 5)
    // Turning the camera to PA 0 puts the major axis along its width (x points to PA 90°)
    const [cw, ch] = boxAlongCamera([w, h], 0, { maj: 3, min: 1, pa: 90 })
    expect(cw).toBeCloseTo(3, 5)
    expect(ch).toBeCloseTo(1, 5)
    // M31 (PA 35°) with the camera at PA −55° (125°) lies along the frame's long side
    const [mw, mh] = boxAlongCamera([0, 0], 125, { maj: 3, min: 1, pa: 35 })
    expect(mw).toBeCloseTo(3, 5)
    expect(mh).toBeCloseTo(1, 5)
  })
  it('keeps exit pupils at 2 mm or more for faint galaxies', async () => {
    const { eyepieceFor } = await import('@/lib/astronomy/session-plan')
    const hw = { apertureMm: 200, focalLengthMm: 1200 } as Hardware
    const g = eyepieceFor(9.3 / 60, hw, true)!
    expect(g.exitPupilMm).toBeGreaterThanOrEqual(2)
    const p = eyepieceFor(18 / 3600, hw)!
    expect(Math.round(p.mag)).toBe(250)
  })
})
