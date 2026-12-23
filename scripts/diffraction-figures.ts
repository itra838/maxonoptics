// Computes the star images for the spider-vane article: the Fourier transform of four telescope apertures.
// Run: npx tsx scripts/diffraction-figures.ts
import sharp from 'sharp'

const N = 360 // samples across the aperture
const OUT = 420 // pixels per picture
const FIELD = 60 // half-width of the picture, in units of wavelength / aperture
const VANE = 0.012 // vane width as a share of the aperture
const HOLE = 0.3

type Blocked = (x: number, y: number) => boolean
const straight = (count: number): Blocked => (x, y) => {
  for (let k = 0; k < count; k++) {
    const a = Math.PI / 2 + (2 * Math.PI * k) / count
    const along = x * Math.cos(a) + y * Math.sin(a), off = -x * Math.sin(a) + y * Math.cos(a)
    if (along > 0 && Math.abs(off) < VANE) return true
  }
  return false
}
/** Three arms, each an arc turning through `turn` degrees between the small mirror and the rim. */
const curved = (turn: number): Blocked => {
  const chord = 1 - HOLE, t = (turn * Math.PI) / 180, R = chord / 2 / Math.sin(t / 2), sag = R * Math.cos(t / 2), mid = HOLE + chord / 2
  return (x, y) => {
    for (let k = 0; k < 3; k++) {
      const a = Math.PI / 2 + (2 * Math.PI * k) / 3
      const u = x * Math.cos(a) + y * Math.sin(a), v = -x * Math.sin(a) + y * Math.cos(a)
      if (v >= -1e-9 && Math.abs(Math.hypot(u - mid, v + sag) - R) < VANE && u > HOLE * 0.9) return true
    }
    return false
  }
}

function picture(blocked: Blocked) {
  const step = 2 / N, rows: { y: number; xs: number[] }[] = []
  for (let j = 0; j < N; j++) {
    const y = -1 + (j + 0.5) * step, xs: number[] = []
    for (let i = 0; i < N; i++) { const x = -1 + (i + 0.5) * step, r = Math.hypot(x, y); if (r <= 1 && r >= HOLE && !blocked(x, y)) xs.push(x) }
    rows.push({ y, xs })
  }
  const sum = new Float64Array(OUT * OUT)
  // Several colours blur the fine rings the way real starlight does.
  for (const colour of [0.84, 0.88, 0.92, 0.96, 1, 1.04, 1.08, 1.12, 1.16]) {
    const freq = Array.from({ length: OUT }, (_, k) => ((k - OUT / 2 + 0.5) / (OUT / 2)) * FIELD / colour)
    const re = new Float64Array(OUT * N), im = new Float64Array(OUT * N)
    rows.forEach(({ xs }, j) => freq.forEach((q, k) => { let a = 0, b = 0; for (const x of xs) { const p = Math.PI * q * x; a += Math.cos(p); b += Math.sin(p) } re[k * N + j] = a; im[k * N + j] = b }))
    freq.forEach((qy, m) => {
      const c = rows.map((r) => Math.cos(Math.PI * qy * r.y)), s = rows.map((r) => Math.sin(Math.PI * qy * r.y))
      for (let k = 0; k < OUT; k++) {
        let a = 0, b = 0
        for (let j = 0; j < N; j++) { const p = re[k * N + j], q = im[k * N + j]; a += p * c[j] - q * s[j]; b += p * s[j] + q * c[j] }
        sum[m * OUT + k] += a * a + b * b
      }
    })
  }
  return sum
}

const names = ['No vanes', 'Four straight vanes', 'Three straight vanes', 'Three curved vanes, 60 degrees each']
const shapes: Blocked[] = [() => false, straight(4), straight(3), curved(60)]
const pictures = shapes.map(picture)
const top = (p: Float64Array) => p.reduce((a, b) => Math.max(a, b), 0)
const peak = top(pictures[0])
async function save(p: Float64Array, k: number) {
  const px = Buffer.alloc(OUT * OUT * 3)
  p.forEach((v, i) => {
    const t = Math.min(1, Math.max(0, 1 + Math.log10(v / peak + 1e-12) / 5.6)) ** 1.5 // logarithmic, five and a half decades
    px[i * 3] = Math.round(6 + 249 * t ** 1.25); px[i * 3 + 1] = Math.round(9 + 246 * t ** 1.1); px[i * 3 + 2] = Math.round(19 + 236 * t ** 0.85)
  })
  await sharp(px, { raw: { width: OUT, height: OUT, channels: 3 } }).webp({ quality: 88 }).toFile(`public/figures/spider-${k + 1}.webp`)
  console.log(names[k], 'peak against no vanes', (top(p) / peak).toFixed(3))
}
void Promise.all(pictures.map(save))
