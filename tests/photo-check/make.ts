// Synthetic photos with known answers.
import type { Plane } from '@/lib/photo-check/photo'

/** Repeatable noise */
export function dice(seed = 1) {
  let s = seed
  const flat = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s + 0.5) / 2 ** 32 }
  return { flat, normal: () => Math.sqrt(-2 * Math.log(flat())) * Math.cos(2 * Math.PI * flat()) }
}

export interface Shape { /** FWHM along and across, pixels */ a: number; b: number; deg: number }
export function starField(w: number, h: number, shape: (x: number, y: number) => Shape, { step = 45, sky = 1000, noise = 10, seed = 1 } = {}): Plane {
  const data = new Uint16Array(w * h), f = new Float64Array(w * h).fill(sky), d = dice(seed)
  for (let gy = step / 2; gy < h; gy += step) for (let gx = step / 2; gx < w; gx += step) {
    const x = gx + 8 * (d.flat() - 0.5), y = gy + 8 * (d.flat() - 0.5), top = 1500 + 15000 * d.flat() ** 2
    const { a, b, deg } = shape(x, y), c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), k = 4 * Math.log(2)
    for (let j = Math.max(0, Math.floor(y - 20)); j < Math.min(h, y + 20); j++) for (let i = Math.max(0, Math.floor(x - 20)); i < Math.min(w, x + 20); i++) {
      const u = (i - x) * c + (j - y) * s, v = (j - y) * c - (i - x) * s
      f[j * w + i] += top * Math.exp(-k * ((u / a) ** 2 + (v / b) ** 2))
    }
  }
  for (let i = 0; i < f.length; i++) data[i] = Math.max(0, Math.round(f[i] + noise * d.normal()))
  return { data, width: w, height: h }
}

type Card = [string, string | number | boolean]
/** A FITS file: big-endian numbers after a header in 80-letter lines */
export function fits(w: number, h: number, value: (i: number) => number, cards: Card[] = [], bits: 8 | 16 = 16): ArrayBuffer {
  const all: Card[] = [['SIMPLE', true], ['BITPIX', bits], ['NAXIS', 2], ['NAXIS1', w], ['NAXIS2', h], ...(bits === 16 ? [['BZERO', 32768], ['BSCALE', 1]] as Card[] : []), ...cards]
  const lines = all.map(([k, v]) => `${k.padEnd(8)}= ${(typeof v === 'boolean' ? (v ? 'T' : 'F') : typeof v === 'string' ? `'${v}'` : String(v)).padStart(20)}`.padEnd(80))
  const head = [...lines, 'END'.padEnd(80)].join('')
  const start = Math.ceil(head.length / 2880) * 2880, size = w * h * (bits / 8)
  const out = new ArrayBuffer(start + Math.ceil(size / 2880) * 2880)
  new Uint8Array(out).set(new TextEncoder().encode(head.padEnd(start)))
  const view = new DataView(out, start)
  for (let i = 0; i < w * h; i++) if (bits === 16) view.setInt16(i * 2, value(i) - 32768); else view.setUint8(i, value(i))
  return out
}
