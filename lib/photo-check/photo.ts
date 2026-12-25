// What every check works on: the numbers of one photo, the way the file stored them.
export type Samples = Uint8Array | Uint16Array | Float32Array
export type Header = Record<string, string | number | boolean>

export interface Photo {
  name: string
  width: number
  height: number
  /** One plane, or red, green and blue. Row by row, the first row of the file first. */
  planes: Samples[]
  /** The largest value the file can hold: 255, 65535, or 1 for photos saved as fractions */
  white: number
  /** What the camera program wrote into the file. Empty for PNG and JPG. */
  header: Header
  /** Color pattern of the sensor, such as RGGB, when the photo still is one plane of mixed colors */
  bayer: string | null
  format: 'FITS' | 'XISF' | 'PNG' | 'JPG'
  /** The first row of the file is the bottom of the picture */
  bottomUp: boolean
}

export interface Plane { data: Samples | Float32Array; width: number; height: number }

const TEXT = /^[\s'"]+|[\s'"]+$/g
export function text(h: Header, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = h[k]
    if (v === undefined || v === null) continue
    const s = String(v).replace(TEXT, '')
    if (s) return s
  }
  return null
}
/** The first of the keys that holds a number. Some programs write numbers as text. */
export function num(h: Header, ...keys: string[]): number | null {
  for (const k of keys) {
    const s = text(h, k)
    if (s !== null && /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return Number(s)
  }
  return null
}
const positive = (v: number | null) => (v !== null && v > 0 ? v : null)

/** The facts the checks need, under the names the common camera programs use for them. */
export interface Facts {
  camera: string | null
  target: string | null
  filter: string | null
  /** light, flat, bias or dark, when the file says so */
  kind: 'light' | 'flat' | 'bias' | 'dark' | null
  /** Milliseconds, in the clock the camera program used (UTC in the standard) */
  start: number | null
  startText: string | null
  exposureSec: number | null
  /** Pixel size in the file, so binning is included */
  pixelUm: number | null
  focalMm: number | null
  apertureMm: number | null
  gain: number | null
  /** Electrons per count */
  ePerAdu: number | null
  sensorC: number | null
}

export function factsOf(h: Header): Facts {
  const type = (text(h, 'IMAGETYP', 'FRAME') ?? '').toLowerCase()
  const startText = text(h, 'DATE-OBS')
  const at = startText ? Date.parse(/[zZ]$|[+-]\d\d:?\d\d$/.test(startText) ? startText : `${startText}Z`) : NaN
  // XPIXSZ is the size after binning in the usual convention (SBIG, MaxIm, N.I.N.A., ASIAIR).
  const pixelUm = positive(num(h, 'XPIXSZ', 'PIXSIZE1'))
  const focalMm = positive(num(h, 'FOCALLEN'))
  const ratio = positive(num(h, 'FOCRATIO'))
  return {
    camera: text(h, 'INSTRUME', 'CAMERA', 'CAMMODEL'),
    target: text(h, 'OBJECT'),
    filter: text(h, 'FILTER'),
    kind: /flat/.test(type) ? 'flat' : /bias|offset/.test(type) ? 'bias' : /dark/.test(type) ? 'dark' : /light|object|science/.test(type) ? 'light' : null,
    start: Number.isFinite(at) ? at : null,
    startText,
    exposureSec: num(h, 'EXPTIME', 'EXPOSURE'),
    pixelUm,
    focalMm,
    apertureMm: positive(num(h, 'APERTURE', 'APTDIA')) ?? (focalMm && ratio ? focalMm / ratio : null),
    gain: num(h, 'GAIN', 'ISOSPEED'),
    ePerAdu: positive(num(h, 'EGAIN')),
    sensorC: num(h, 'CCD-TEMP'),
  }
}

/** Color of each position in the sensor's 2 by 2 pattern, for the pixels as they lie in the file */
export function patternOf(h: Header): string | null {
  const p = text(h, 'BAYERPAT', 'COLORTYP')?.toUpperCase() ?? ''
  if (!/^[RGB]{4}$/.test(p)) return null
  const dx = Math.abs(num(h, 'XBAYROFF') ?? 0) % 2, dy = Math.abs(num(h, 'YBAYROFF') ?? 0) % 2
  return [0, 1, 2, 3].map((i) => p[((i & 1) ^ dx) + 2 * ((i >> 1) ^ dy)]).join('')
}

/**
 * The plane stars are measured on, at full size. Color sensors have green at every second pixel, so
 * the gaps are filled from the four green neighbors. Finished color photos use their green plane.
 */
export function measurePlane(p: Photo): Plane {
  const { width: w, height: h } = p
  if (p.planes.length >= 3) return { data: p.planes[1], width: w, height: h }
  const src = p.planes[0]
  if (!p.bayer) return { data: src, width: w, height: h }
  const out = new Float32Array(w * h)
  const green = [...p.bayer].map((c) => c === 'G')
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (green[(x & 1) + 2 * (y & 1)]) {
        out[i] = src[i]
        continue
      }
      let t = 0, n = 0
      if (x > 0) { t += src[i - 1]; n++ }
      if (x < w - 1) { t += src[i + 1]; n++ }
      if (y > 0) { t += src[i - w]; n++ }
      if (y < h - 1) { t += src[i + w]; n++ }
      out[i] = t / n
    }
  }
  return { data: out, width: w, height: h }
}

/** Untouched pixels of one color, which is what noise has to be measured on. Color sensors give the first green. */
export function noisePlane(p: Photo): Plane {
  if (p.planes.length >= 3) return { data: p.planes[1], width: p.width, height: p.height }
  if (!p.bayer) return { data: p.planes[0], width: p.width, height: p.height }
  const at = p.bayer.indexOf('G')
  const w = p.width >> 1, h = p.height >> 1
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = p.planes[0][(2 * y + (at >> 1)) * p.width + 2 * x + (at & 1)]
  return { data: out, width: w, height: h }
}
