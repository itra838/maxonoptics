// Where in the sky a photo points, from the position its program wrote into the file.
import { LAST_PHOTO_KEY, type SolvedPhoto } from '@/lib/astronomy/camera-angle'
import { num, text, type Header } from './photo'

export interface SkyPosition {
  /** Middle of the photo, degrees, J2000 */
  raDeg: number
  decDeg: number
  /** Direction of the photo's upright side, degrees from north through east, 0 to 180. Null when the file does not say. */
  paDeg: number | null
  widthDeg: number | null
  heightDeg: number | null
  /** The photo shows the sky mirrored, as through a star diagonal. Null when the file doesn't say which row comes first. */
  mirrored: boolean | null
  /** solved: a full position with scale and angle. mount: only where the telescope said it pointed. */
  source: 'solved' | 'mount'
}

const RAD = Math.PI / 180
const wrap = (d: number, full: number) => ((d % full) + full) % full

/** "05 35 17.3", "5:35:17" or a plain number */
function sexagesimal(s: string): number | null {
  const m = /^([+-]?)\s*(\d+)[\s:hd°]+(\d+)(?:[\s:m'′]+(\d+(?:\.\d+)?))?/.exec(s.trim())
  if (!m) return null
  const v = Number(m[2]) + Number(m[3]) / 60 + Number(m[4] ?? 0) / 3600
  return m[1] === '-' ? -v : v
}

function matrix(h: Header): [number, number, number, number] | null {
  const cd = ['CD1_1', 'CD1_2', 'CD2_1', 'CD2_2'].map((k) => num(h, k))
  if (cd.some((v) => v !== null) && cd[0] !== null && cd[3] !== null) return [cd[0], cd[1] ?? 0, cd[2] ?? 0, cd[3]]
  const dx = num(h, 'CDELT1'), dy = num(h, 'CDELT2')
  if (!dx || !dy) return null
  if (num(h, 'PC1_1') !== null) return [dx * num(h, 'PC1_1')!, dx * (num(h, 'PC1_2') ?? 0), dy * (num(h, 'PC2_1') ?? 0), dy * (num(h, 'PC2_2') ?? 1)]
  const r = (num(h, 'CROTA2', 'CROTA1') ?? 0) * RAD
  return [dx * Math.cos(r), -dy * Math.sin(r), dx * Math.sin(r), dy * Math.cos(r)]
}

/** With the first row at the bottom, a normal photo has east to the left of north; with it on top the matrix comes out the other way round. */
function mirroredIn(h: Header, m: readonly number[]): boolean | null {
  const rows = String(h.ROWORDER ?? '')
  const topDown = /TOP/i.test(rows) ? true : /BOTTOM/i.test(rows) ? false : null
  return topDown === null ? null : m[0] * m[3] - m[1] * m[2] > 0 !== topDown
}

export function positionOf(h: Header, width: number, height: number, pixelUm: number | null, focalMm: number | null): SkyPosition | null {
  const m = matrix(h), ra0 = num(h, 'CRVAL1'), dec0 = num(h, 'CRVAL2')
  if (m && ra0 !== null && dec0 !== null && /RA/i.test(text(h, 'CTYPE1') ?? 'RA') && m[0] * m[3] - m[1] * m[2] !== 0) {
    // Pixels are counted from 1 in FITS, so the middle of 100 pixels is 50.5.
    const dx = (width + 1) / 2 - (num(h, 'CRPIX1') ?? (width + 1) / 2), dy = (height + 1) / 2 - (num(h, 'CRPIX2') ?? (height + 1) / 2)
    const xi = (m[0] * dx + m[1] * dy) * RAD, eta = (m[2] * dx + m[3] * dy) * RAD, d = dec0 * RAD
    const den = Math.cos(d) - eta * Math.sin(d)
    const turn = Math.atan2(xi, den)
    const dec = Math.atan2((Math.sin(d) + eta * Math.cos(d)) * Math.cos(turn), den)
    // The axes were given at the reference point. North turns a little on the way to the middle.
    const north = Math.atan2(Math.sin(turn) * Math.sin(d), Math.cos(turn)) / RAD
    if (Math.abs(dec0) <= 90) return {
      raDeg: wrap(ra0 + turn / RAD, 360), decDeg: dec / RAD, paDeg: wrap(Math.atan2(m[1], m[3]) / RAD + north, 180),
      widthDeg: Math.hypot(m[0], m[2]) * width, heightDeg: Math.hypot(m[1], m[3]) * height, mirrored: mirroredIn(h, m), source: 'solved',
    }
  }
  const raText = text(h, 'OBJCTRA', 'RA'), decText = text(h, 'OBJCTDEC', 'DEC')
  // Written as hours, minutes, seconds, or as plain degrees.
  const hours = raText ? sexagesimal(raText) : null
  const ra = hours !== null ? hours * 15 : num(h, 'RA', 'CRVAL1'), dec = (decText ? sexagesimal(decText) : null) ?? num(h, 'DEC', 'CRVAL2')
  if (ra === null || dec === null || ra < 0 || ra >= 360 || Math.abs(dec) > 90 || (ra === 0 && dec === 0)) return null
  const scale = pixelUm && focalMm ? (0.206265 * pixelUm) / focalMm / 3.6 : null
  const pa = num(h, 'POSANGLE', 'ROTSKYPA', 'OBJCTROT')
  return { raDeg: ra, decDeg: dec, paDeg: pa === null ? null : wrap(pa, 180), widthDeg: scale && scale * width, heightDeg: scale && scale * height, mirrored: null, source: 'mount' }
}

/** Opens Sky Explorer's framing view at the same place and angle. Only a photo with a full position can do that. */
export function frameLink(p: SkyPosition, name: string | null): string | null {
  if (p.paDeg === null || !p.widthDeg || !p.heightDeg) return null
  const q = new URLSearchParams({ frame: '1', ra: p.raDeg.toFixed(5), dec: p.decDeg.toFixed(5), pa: p.paDeg.toFixed(2), w: p.widthDeg.toFixed(4), h: p.heightDeg.toFixed(4) })
  if (name) q.set('name', name.slice(0, 60))
  return `/tools/sky-planner?${q}`
}

/** Remembered on this device, so Sky Explorer can say how far to turn the camera (lib/astronomy/camera-angle.ts). */
export function rememberPhoto(p: SkyPosition, name: string): void {
  if (p.source !== 'solved' || p.paDeg === null || !p.widthDeg || !p.heightDeg) return
  const last: SolvedPhoto = { ra: p.raDeg, dec: p.decDeg, pa: p.paDeg, w: p.widthDeg, h: p.heightDeg, mirrored: p.mirrored === true, name: name.slice(0, 80), at: new Date().toISOString() }
  try {
    window.localStorage.setItem(LAST_PHOTO_KEY, JSON.stringify(last))
  } catch {}
}

export function raText(deg: number): string {
  const t = Math.round((wrap(deg, 360) / 15) * 3600) % 86400
  return `${Math.floor(t / 3600)}h ${String(Math.floor(t / 60) % 60).padStart(2, '0')}m ${String(t % 60).padStart(2, '0')}s`
}
export function decText(deg: number): string {
  const t = Math.round(Math.abs(deg) * 60)
  return `${deg < 0 && t ? '−' : '+'}${Math.floor(t / 60)}° ${String(t % 60).padStart(2, '0')}′`
}
