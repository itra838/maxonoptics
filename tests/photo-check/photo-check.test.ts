import { readFileSync } from 'node:fs'
import { zlibSync } from 'fflate'
import { encode } from 'fast-png'
import { describe, expect, it, vi } from 'vitest'
import { bortle, cornerText, gapOf, gapsOf, readMaskText, readPhoto, readRingText, towards } from '@/lib/photo-check/advice'
import { readCamera, readSky } from '@/lib/photo-check/camera'
import { parseCameras, withCamera, type SavedCamera } from '@/lib/photo-check/cameras'
import { checkCorners } from '@/lib/photo-check/corners'
import { EXAMPLE_NIGHT } from '@/lib/photo-check/example-night'
import { readMask } from '@/lib/photo-check/focus'
import { loadPhoto, upright } from '@/lib/photo-check/load'
import { readRing } from '@/lib/photo-check/mirrors'
import { compareNight, eveningOf, nightCsv, type Frame } from '@/lib/photo-check/night'
import { factsOf, measurePlane, patternOf, type Photo, type Plane } from '@/lib/photo-check/photo'
import { cut } from '@/lib/photo-check/picture'
import { decText, frameLink, positionOf, raText } from '@/lib/photo-check/position'
import { brightest, reportOn } from '@/lib/photo-check/report'
import { findStars, median } from '@/lib/photo-check/stars'
import { dice, fits, starField, type Shape } from './make'

const W = 1200, H = 900
const cornersOf = (shape: (x: number, y: number) => Shape) => checkCorners(findStars(starField(W, H, shape), 65535).stars, W, H)
const round = (a: number): Shape => ({ a, b: a, deg: 0 })
const shipped = (name: string) => {
  const b = readFileSync(`public/samples/${name}`)
  return loadPhoto(name, b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer)
}

describe('opening photos', () => {
  const v = (i: number) => (i * 37) % 65536
  it('reads 16-bit FITS exactly, with its notes', async () => {
    const p = await loadPhoto('a.fits', fits(40, 32, v, [['BAYERPAT', 'RGGB'], ['EXPTIME', 30], ['OBJECT', 'M 37']]))
    expect(p).toMatchObject({ width: 40, height: 32, white: 65535, bayer: 'RGGB', format: 'FITS' })
    expect([...p.planes[0].slice(0, 5)]).toEqual([0, 1, 2, 3, 4].map(v))
    expect(p.planes[0].at(-1)).toBe(v(1279))
    expect(factsOf(p.header)).toMatchObject({ target: 'M 37', exposureSec: 30 })
  })
  it('reads 16-bit PNG exactly', async () => {
    const data = Uint16Array.from({ length: 1280 }, (_, i) => v(i))
    const png = encode({ width: 40, height: 32, data, depth: 16, channels: 1 })
    const p = await loadPhoto('a.png', png.buffer.slice(png.byteOffset, png.byteOffset + png.length) as ArrayBuffer)
    expect(p.white).toBe(65535)
    expect([...p.planes[0]]).toEqual([...data])
  })
  it('reads XISF stored in shuffled, compressed pieces', async () => {
    const data = Uint16Array.from({ length: 1280 }, (_, i) => v(i)), bytes = new Uint8Array(data.buffer), n = data.length
    const mixed = Uint8Array.from({ length: 2 * n }, (_, i) => bytes[(i % n) * 2 + Math.floor(i / n)])
    const parts = [zlibSync(mixed.subarray(0, 1000)), zlibSync(mixed.subarray(1000))], size = parts[0].length + parts[1].length
    const xml = `<?xml version="1.0" encoding="UTF-8"?><xisf version="1.0" xmlns="http://www.pixinsight.com/xisf"><Image geometry="40:32:1" sampleFormat="UInt16" colorSpace="Gray" location="attachment:4096:${size}" compression="zlib+sh:2560:2" subblocks="${parts[0].length},1000:${parts[1].length},1560"/></xisf>`
    const file = new Uint8Array(4096 + size)
    file.set(new TextEncoder().encode('XISF0100'))
    new DataView(file.buffer).setUint32(8, xml.length, true)
    file.set(new TextEncoder().encode(xml), 16)
    file.set(parts[0], 4096)
    file.set(parts[1], 4096 + parts[0].length)
    expect([...(await loadPhoto('a.xisf', file.buffer)).planes[0]]).toEqual([...data])
  })
  it('never fetches a picture an XISF file says is on the internet', async () => {
    const asked = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(new Uint8Array(4096)))
    for (const [where, compression] of [['url(https://example.com/a)', ''], ['url(https://example.com/a)', ' compression="zlib:4096"'], ['path(/etc/hosts)', '']]) {
      const xml = `<?xml version="1.0" encoding="UTF-8"?><xisf version="1.0" xmlns="http://www.pixinsight.com/xisf"><Image geometry="64:64:1" sampleFormat="UInt8" colorSpace="Gray" location="${where}"${compression}/></xisf>`
      const file = new Uint8Array(4096)
      file.set(new TextEncoder().encode('XISF0100'))
      new DataView(file.buffer).setUint32(8, xml.length, true)
      file.set(new TextEncoder().encode(xml), 16)
      await expect(loadPhoto('a.xisf', file.buffer)).rejects.toThrow(/somewhere else/)
    }
    expect(asked).not.toHaveBeenCalled()
    asked.mockRestore()
  })
  it('says what is wrong with a file it cannot open', async () => {
    const whole = fits(200, 200, v)
    await expect(loadPhoto('a.fits', whole.slice(0, 20000))).rejects.toThrow(/cut off/)
    await expect(loadPhoto('a.cr2', new ArrayBuffer(100))).rejects.toThrow(/raw/)
    await expect(loadPhoto('a.txt', new ArrayBuffer(0))).rejects.toThrow(/not a FITS/)
    await expect(loadPhoto('a.png', new TextEncoder().encode('\x89PNG\r\n\x1a\nxxxx').buffer as ArrayBuffer)).rejects.toThrow()
  })
  it('turns a photo stored from the bottom up, pattern included', async () => {
    const p = await loadPhoto('a.fits', fits(32, 32, (i) => Math.floor(i / 32), [['BAYERPAT', 'RGGB'], ['ROWORDER', 'BOTTOM-UP']]))
    expect([...p.planes[0]]).toEqual(Array.from({ length: 1024 }, (_, i) => 31 - Math.floor(i / 32)))
    expect(p.bayer).toBe('GBRG')
    expect(upright(p)).toBe(p)
    expect(patternOf({ BAYERPAT: 'RGGB', XBAYROFF: 1 })).toBe('GRBG')
  })
})

describe('stars', () => {
  it('measures width and shape', () => {
    const s = findStars(starField(W, H, () => ({ a: 6, b: 4, deg: 30 })), 65535)
    expect(s.stars.length).toBeGreaterThan(300)
    expect(median(s.stars.map((x) => x.fwhm)) / Math.sqrt(24)).toBeCloseTo(1, 1)
    expect(median(s.stars.map((x) => x.ecc))).toBeCloseTo(Math.sqrt(1 - (4 / 6) ** 2), 1)
  })
  it('measures a color sensor on its green pixels', () => {
    const f = starField(W, H, () => round(5))
    // Red and blue see half the light.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x + y) % 2 === 0) f.data[y * W + x] /= 2
    const s = findStars(measurePlane({ name: '', width: W, height: H, planes: [f.data], white: 65535, header: {}, bayer: 'RGGB', format: 'FITS', bottomUp: false } as Photo), 65535)
    expect(median(s.stars.map((x) => x.fwhm))).toBeGreaterThan(4.7)
    expect(median(s.stars.map((x) => x.fwhm))).toBeLessThan(5.7)
  })
  it('counts the same stars on a color sensor as on a mono one, and none in color noise', () => {
    const color = (data: Uint16Array, width: number, height: number) => findStars(measurePlane({ name: '', width, height, planes: [data], white: 65535, header: {}, bayer: 'RGGB', format: 'FITS', bottomUp: false }), 65535).count
    const field = starField(W, H, () => round(4), { step: 60, noise: 30 })
    expect(findStars(field, 65535).count).toBe(20 * 15)
    expect(Math.abs(color(field.data as Uint16Array, W, H) - 300)).toBeLessThanOrEqual(3)
    const d = dice(11)
    expect(color(Uint16Array.from({ length: 2000 * 1500 }, () => 1000 + 30 * d.normal()), 2000, 1500)).toBe(0)
  })
  it('finds none in plain noise', () => {
    const d = dice(3)
    expect(findStars({ data: Uint16Array.from({ length: 250000 }, () => 1000 + 20 * d.normal()), width: 500, height: 500 }, 65535).count).toBeLessThan(3)
  })
})

describe('corners', () => {
  it('stays quiet about an even photo', () => expect(cornersOf(() => round(4)).cause).toBe('even'))
  it('tells one soft side from soft corners', () => {
    expect(cornersOf((x) => round(4 + (2.5 * (W - x)) / W))).toMatchObject({ cause: 'tilt', softest: expect.stringMatching(/left/) })
    const out = cornersOf((x, y) => {
      const dx = x - W / 2, dy = y - H / 2, r = (dx * dx + dy * dy) / ((W * W + H * H) / 4)
      return { a: 4 + 4 * r, b: 4 + 0.8 * r, deg: (Math.atan2(dy, dx) * 180) / Math.PI }
    })
    expect(out).toMatchObject({ cause: 'spacing', stretch: 'out' })
  })
  it('puts one shared direction down to movement', () => {
    const c = cornersOf(() => ({ a: 7, b: 4, deg: 20 }))
    expect(c.cause).toBe('trailing')
    expect(cornerText(c)).toMatch(/movement/)
  })
})

const RAD = Math.PI / 180
function maskStar(miss: number): Plane {
  const n = 301, m = 150, d = dice(5)
  const lines = [[70, 0], [90, miss], [110, 0]]
  return { width: n, height: n, data: Float32Array.from({ length: n * n }, (_, i) => {
    const x = (i % n) - m, y = Math.floor(i / n) - m, r = Math.hypot(x, y)
    return 500 + 8 * d.normal() + 20000 * Math.exp(-(r * r) / 30) + lines.reduce((t, [a, o]) => t + 1500 * Math.exp(-r / 70) * Math.exp(-((x * Math.cos(a * RAD) + y * Math.sin(a * RAD) - o) ** 2) / 4), 0)
  }) }
}
describe('focus mask', () => {
  it('measures how far the middle spike misses', () => {
    expect(Math.abs(readMask(maskStar(0))!.offset)).toBeLessThan(0.3)
    expect(Math.abs(readMask(maskStar(5))!.offset)).toBeCloseTo(5, 0)
    expect(Math.sign(readMask(maskStar(5))!.offset)).toBe(-Math.sign(readMask(maskStar(-5))!.offset))
  })
  it('sees no mask in a plain star', () => expect(readMask(cut(starField(400, 400, () => round(5), { step: 400 }), 200, 200, 120)!)).toBeNull())
  it('counts the depth of focus as in focus', () => {
    const at = (offset: number, setup = { pixelUm: 3.76, focalMm: 480, apertureMm: 80 } as Parameters<typeof readMaskText>[1]) => readMaskText({ ...readMask(maskStar(0))!, offset, error: 0.05 }, setup)
    expect(at(0.8).state).toBe('focused')
    expect(at(3)).toMatchObject({ state: 'off', travel: 110 })
    expect(at(0.8, { pixelUm: null, focalMm: null, apertureMm: null })).toMatchObject({ state: 'off', travel: null })
  })
  it('reads the shipped example', async () => {
    const q = measurePlane(await shipped('focus-mask.fits.fz')), c = brightest(q)
    expect(readMask(cut(q, c.x, c.y, 128)!)).not.toBeNull()
  })
})

function ringStar(shift: number, hole = 14): Plane {
  const n = 161, d = dice(9)
  const soft = (x: number) => 1 / (1 + Math.exp(x))
  return { width: n, height: n, data: Float32Array.from({ length: n * n }, (_, i) => {
    const x = (i % n) - 80, y = Math.floor(i / n) - 80
    return 500 + 20 * d.normal() + 8000 * soft(Math.hypot(x, y) - 40) * (1 - (hole ? soft(Math.hypot(x - shift, y) - hole) : 0))
  }) }
}
describe('mirror alignment', () => {
  it('measures the shift of the dark middle', () => {
    expect(readRing(ringStar(0))).toMatchObject({ offPercent: expect.closeTo(0, 0) })
    const r = readRing(ringStar(6))
    if (typeof r === 'string') throw new Error(r)
    expect(r.offPercent).toBeGreaterThan(13)
    expect(r.offPercent).toBeLessThan(17)
    expect(towards(r.towardsDeg)).toBe('right')
    expect(readRingText(r, 'sct').warn).toBe(true)
  })
  it('does not judge a telescope without a dark middle', () => expect(readRing(ringStar(0, 0))).toBe('no-hole'))
})

describe('camera and sky', () => {
  const shot = (electrons: number, seed: number): Plane => {
    const d = dice(seed), gain = 0.5, read = 3
    return { width: 400, height: 400, data: Uint16Array.from({ length: 160000 }, () => Math.round(500 + (electrons + Math.sqrt(electrons) * d.normal() + read * d.normal()) / gain)) }
  }
  it('finds gain and read noise', () => {
    const r = readCamera([shot(15000, 1), shot(15000, 2)], [shot(0, 3), shot(0, 4)], 65535)
    if (typeof r === 'string') throw new Error(r)
    expect(r.ePerAdu).toBeCloseTo(0.5, 1)
    expect(r.readNoiseE).toBeGreaterThan(2.8)
    expect(r.readNoiseE).toBeLessThan(3.2)
    expect(r.offsetAdu).toBeCloseTo(500, 0)
  })
  it('refuses photos that cannot work', () => {
    expect(readCamera([shot(100, 1), shot(100, 2)], [shot(0, 3), shot(0, 4)], 65535)).toBe('flat-dark')
    expect(readCamera([shot(15000, 1), shot(9000, 2)], [shot(0, 3), shot(0, 4)], 65535)).toBe('flats-differ')
  })
  it('turns more light into a brighter sky', () => {
    const s = { ePerAdu: 1, offsetAdu: 500, exposureSec: 60, pixelUm: 3.76, focalMm: 480, apertureMm: 80, band: 'lum' as const }
    const a = readSky(1500, s)!, b = readSky(10500, s)!
    expect(a.mag - b.mag).toBeCloseTo(2.5, 5)
    expect(readSky(400, s)).toBeNull()
    expect([21.8, 20.5, 17].map(bortle)).toEqual(['1 to 2', '4', '8 to 9'])
  })
  it('keeps one test per camera and setting, and ignores damaged data', () => {
    const c: SavedCamera = { camera: 'A', gain: 100, ePerAdu: 1, readNoiseE: 2, fullWellE: 3, offsetAdu: 0, tested: '2026-12-25' }
    expect(withCamera([c, { ...c, gain: 0 }], { ...c, camera: 'a', ePerAdu: 9 }).map((x) => x.ePerAdu)).toEqual([9, 1])
    expect(parseCameras(JSON.stringify({ version: 1, cameras: [c, { ...c, ePerAdu: 'x' }, null] }))).toEqual([c])
    for (const bad of [null, '', '{', '[]', '{"version":2,"cameras":[]}', 'null']) expect(parseCameras(bad)).toEqual([])
  })
})

describe('a night', () => {
  const frame = (i: number, over: Partial<Frame> = {}): Frame => ({ name: `L${i}.fits`, width: 100, height: 100, facts: { kind: 'light', filter: 'L', start: i * 60000, startText: null, exposureSec: 60, sensorC: null, target: 'M 31' }, stars: 500, measured: 300, fwhm: 3 + (i % 3) * 0.05, hfr: 1.6, ecc: 0.3, sky: 5, ...over })
  const ten = Array.from({ length: 10 }, (_, i) => frame(i))
  it('names each fault, and leaves a steady night alone', () => {
    expect(compareNight(ten)).toMatchObject({ good: 10, exposureSec: 600, drift: null })
    const bad = compareNight([...ten, frame(10, { fwhm: 5 }), frame(11, { ecc: 0.8 }), frame(12, { stars: 200 }), frame(13, { sky: 15 }), frame(14, { stars: 0, measured: 0, fwhm: null, hfr: null, ecc: null })])
    expect(bad.frames.slice(10).map((f) => f.faults)).toEqual([['soft'], ['long'], ['few'], ['bright'], ['none']])
    expect(bad.good).toBe(10)
  })
  it('sees focus creep, and skips groups that are too small', () => {
    expect(compareNight(ten.map((f, i) => ({ ...f, fwhm: 3 + i * 0.15 }))).drift).toBeGreaterThan(20)
    expect(compareNight(ten.slice(0, 3)).thin).toHaveLength(1)
  })
  it('keeps two of the example night out', () => expect(compareNight(EXAMPLE_NIGHT)).toMatchObject({ good: 12 }))
  it('writes a safe spreadsheet, and finds the evening', () => {
    expect(nightCsv(compareNight([frame(0, { name: '=1+1,"x"' })]))).toContain(`"'=1+1,""x"""`)
    expect(eveningOf(Date.UTC(2026, 11, 25, 3))).toBe('2026-12-24')
  })
})

describe('position', () => {
  const h = { CTYPE1: 'RA---TAN', CTYPE2: 'DEC--TAN', CRVAL1: 88.1, CRVAL2: 32.5, CRPIX1: 500.5, CRPIX2: 400.5, CD1_1: -0.001, CD1_2: 0, CD2_1: 0, CD2_2: 0.001 }
  it('reads a solved photo and passes it on', () => {
    const p = positionOf(h, 1000, 800, null, null)!
    expect(p.raDeg).toBeCloseTo(88.1, 6)
    expect(p.widthDeg).toBeCloseTo(1, 3)
    expect(p.heightDeg).toBeCloseTo(0.8, 3)
    expect(new URLSearchParams(frameLink(p, 'M 37 & more')!.split('?')[1]).get('name')).toBe('M 37 & more')
    expect([raText(88.08913), decText(-5.39)]).toEqual([expect.stringMatching(/^5h 52m/), expect.stringMatching(/^[−-]5° 23/)])
  })
  it('tells a mirrored photo from a normal one only when the file says which row is first', () => {
    const is = (over: object) => positionOf({ ...h, ...over }, 1000, 800, null, null)!.mirrored
    expect(is({})).toBeNull()
    expect(is({ ROWORDER: 'BOTTOM-UP' })).toBe(false)
    expect(is({ ROWORDER: 'BOTTOM-UP', CD1_1: 0.001 })).toBe(true)
    expect(is({ ROWORDER: 'TOP-DOWN' })).toBe(true)
    expect(is({ ROWORDER: 'TOP-DOWN', CD2_2: -0.001 })).toBe(false)
  })
  it('makes no link from a pointing without an angle', () => {
    const p = positionOf({ OBJCTRA: '05 52 18', OBJCTDEC: '+32 33 00' }, 1000, 800, 3.76, 480)
    expect(p && frameLink(p, null)).toBeNull()
    expect(positionOf({}, 1000, 800, 3.76, 480)).toBeNull()
  })
})

describe('the report on the example photo', () => {
  it('names the movement, and offers no product for it', async () => {
    const { report } = reportOn(await shipped('m37-origin.fits.fz'), true)
    expect(report.crops).toHaveLength(9)
    expect(report.stars.count).toBeGreaterThan(1500)
    expect(readPhoto(report).list[0].text).toMatch(/longer than wide/)
    expect(gapOf(report)).toBeNull()
    // Movement hides everything else, so nothing but movement may be named.
    expect(gapsOf(report).every((g) => g.kind === 'moved')).toBe(true)
  })
})
