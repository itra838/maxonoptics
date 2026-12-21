// Procedural, script-driven sky compositor (Canvas 2D, zero dependencies).
//
// Every frame is composed from numeric inputs only:
//   • geometry      — camera az/alt/fov, J2000→horizon matrix, Sun/Moon/planet positions
//   • 1–10 levels   — cloudiness, light pollution, seeing, transparency, Moon glow, humidity haze
// Passes: (1) low-res per-pixel atmosphere (twilight base, skyglow, Moon scatter, Milky Way, haze,
// drifting cloud masks, terrain silhouette) upscaled with smoothing; (2) stars with extinction,
// scintillation and cloud occlusion; (3) Moon & planets; (4) overlays (figures, grid, targets, FOV).
// Red mode re-maps every color to luminance-on-red for dark-adapted eyes.
import type { RotationMatrix } from 'astronomy-engine'
import { BRIGHT_STARS, FIGURES, type StarColor } from './bright-stars'
import { altAzToHor, eqjVector, horToAltAz, rotate, type Vec3 } from './ephemeris'
import { clamp, limitingMagnitude } from './sky-variables'
import type { SkyVariables, TargetType } from './types'

const DEG = Math.PI / 180

export interface SceneBody {
  id: string
  name: string
  alt: number
  az: number
  mag: number
}

export interface SceneTarget {
  id: string
  name: string
  alt: number
  az: number
  type: TargetType
  sizeArcmin: [number, number]
  mag: number
  rank: number
}

export interface SkyScene {
  eqjToHor: RotationMatrix
  horToGal: RotationMatrix
  sun: { alt: number; az: number }
  moon: { alt: number; az: number; illumination: number }
  planets: SceneBody[]
  targets: SceneTarget[]
  selectedId: string | null
  /** Instrument field in degrees, drawn around the selected target */
  frame: { w: number; h: number; circular: boolean } | null
  variables: SkyVariables
  showFigures: boolean
}

export interface SkyCamera {
  az: number
  alt: number
  /** vertical field of view in degrees */
  fov: number
}

interface StarRec {
  v: Vec3 // EQJ unit vector
  mag: number
  color: StarColor
  name: string | null
  phase: number
  // per-scene:
  hor: Vec3
}

interface Hit {
  id: string
  x: number
  y: number
  r: number
}

const STAR_RGB: Record<StarColor, [number, number, number]> = {
  b: [190, 210, 255],
  w: [240, 244, 255],
  y: [255, 244, 222],
  o: [255, 214, 170],
  r: [255, 178, 140],
}

// ── deterministic noise ─────────────────────────────────────────────────────
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PERM = (() => {
  const r = mulberry32(1337)
  const p = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  return new Uint8Array([...p, ...p])
})()

function hash2(x: number, y: number) {
  return PERM[(PERM[x & 255] + y) & 255] / 255
}

function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const a = hash2(xi, yi)
  const b = hash2(xi + 1, yi)
  const c = hash2(xi, yi + 1)
  const d = hash2(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

function fbm(x: number, y: number, oct: number): number {
  let s = 0
  let amp = 0.5
  let f = 1
  for (let i = 0; i < oct; i++) {
    s += amp * valueNoise(x * f, y * f)
    f *= 2.03
    amp *= 0.5
  }
  return s / (1 - Math.pow(0.5, oct))
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Terrain / tree-line height (deg) at azimuth, so the horizon reads as a real place. */
export function horizonProfile(az: number): number {
  const a = (az / 360) * 24
  return 0.4 + 1.6 * fbm(a, 3.7, 3) + 0.5 * valueNoise(a * 6, 9.1)
}

// ── renderer ────────────────────────────────────────────────────────────────
export class SkyRenderer {
  private ctx: CanvasRenderingContext2D
  private atmo: HTMLCanvasElement
  private atmoCtx: CanvasRenderingContext2D
  private img: ImageData | null = null
  private cloudBuf = new Float32Array(0)
  private bw = 0
  private bh = 0
  private down = 4
  private w = 0
  private h = 0
  private dpr = 1
  private stars: StarRec[] = []
  private starByName = new Map<string, StarRec>()
  private scene: SkyScene | null = null
  private hits: Hit[] = []
  red = false

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('Canvas 2D unavailable')
    this.ctx = ctx
    this.atmo = document.createElement('canvas')
    const a = this.atmo.getContext('2d')
    if (!a) throw new Error('Canvas 2D unavailable')
    this.atmoCtx = a
    this.buildStars()
  }

  private buildStars() {
    for (const [name, ra, dec, mag, color] of BRIGHT_STARS) {
      const rec: StarRec = { v: eqjVector(ra, dec), mag, color, name, phase: Math.random() * 6.28, hor: [0, 0, 1] }
      this.stars.push(rec)
      this.starByName.set(name, rec)
    }
    // Procedural field: 3.2 < m < 7.6, number density ∝ 10^(0.5 m); 45 % concentrated on the
    // galactic plane. Built in galactic coordinates, rotated to J2000 by the transpose of EQJ→GAL.
    const rnd = mulberry32(20261221)
    const lo = Math.pow(10, 0.5 * 3.2)
    const hi = Math.pow(10, 0.5 * 7.6)
    // Constant EQJ→GAL matrix (IAU), transposed below.
    const G = [
      [-0.0548755604, -0.8734370902, -0.4838350155],
      [0.4941094279, -0.44482963, 0.7469822445],
      [-0.867666149, -0.1980763734, 0.4559837762],
    ]
    const colors: StarColor[] = ['b', 'w', 'w', 'y', 'y', 'o', 'r']
    for (let i = 0; i < 3400; i++) {
      const mag = Math.log10(lo + rnd() * (hi - lo)) / 0.5
      const l = rnd() * 2 * Math.PI
      let sinb: number
      if (rnd() < 0.45) {
        const g = (rnd() + rnd() + rnd() - 1.5) * 0.18
        sinb = Math.sin(g)
      } else sinb = rnd() * 2 - 1
      const cosb = Math.sqrt(1 - sinb * sinb)
      const gx = cosb * Math.cos(l)
      const gy = cosb * Math.sin(l)
      const gz = sinb
      // eqj = Gᵀ · gal
      const v: Vec3 = [
        G[0][0] * gx + G[1][0] * gy + G[2][0] * gz,
        G[0][1] * gx + G[1][1] * gy + G[2][1] * gz,
        G[0][2] * gx + G[1][2] * gy + G[2][2] * gz,
      ]
      this.stars.push({ v, mag, color: colors[Math.floor(rnd() * colors.length)], name: null, phase: rnd() * 6.28, hor: [0, 0, 1] })
    }
  }

  resize(cssW: number, cssH: number, dpr: number) {
    this.w = Math.max(1, Math.floor(cssW))
    this.h = Math.max(1, Math.floor(cssH))
    this.dpr = Math.min(dpr, 2)
    this.canvas.width = Math.floor(this.w * this.dpr)
    this.canvas.height = Math.floor(this.h * this.dpr)
    // Keep the per-pixel pass around 55k samples regardless of screen size.
    this.down = Math.max(3, Math.round(Math.sqrt((this.w * this.h) / 55000)))
    this.bw = Math.ceil(this.w / this.down)
    this.bh = Math.ceil(this.h / this.down)
    this.atmo.width = this.bw
    this.atmo.height = this.bh
    this.img = this.atmoCtx.createImageData(this.bw, this.bh)
    this.cloudBuf = new Float32Array(this.bw * this.bh)
  }

  setScene(scene: SkyScene) {
    this.scene = scene
    for (const s of this.stars) s.hor = rotate(scene.eqjToHor, s.v)
  }

  /** Id of the object under a CSS-pixel point, if any. */
  pick(x: number, y: number): string | null {
    let best: Hit | null = null
    let bestD = Infinity
    for (const h of this.hits) {
      const d = Math.hypot(h.x - x, h.y - y)
      if (d <= Math.max(h.r, 18) && d < bestD) {
        best = h
        bestD = d
      }
    }
    return best?.id ?? null
  }

  // camera basis
  private basis(cam: SkyCamera) {
    const f = altAzToHor(cam.alt, cam.az)
    const r = altAzToHor(0, cam.az + 90)
    const u: Vec3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
    const F = this.h / 2 / Math.tan((cam.fov * DEG) / 2)
    return { f, r, u, F }
  }

  private project(d: Vec3, b: ReturnType<SkyRenderer['basis']>): [number, number] | null {
    const z = d[0] * b.f[0] + d[1] * b.f[1] + d[2] * b.f[2]
    if (z <= 0.02) return null
    const x = d[0] * b.r[0] + d[1] * b.r[1] + d[2] * b.r[2]
    const y = d[0] * b.u[0] + d[1] * b.u[1] + d[2] * b.u[2]
    return [this.w / 2 + (b.F * x) / z, this.h / 2 - (b.F * y) / z]
  }

  private col(r: number, g: number, b: number, a = 1): string {
    if (this.red) {
      const L = Math.min(255, (0.3 * r + 0.59 * g + 0.11 * b) * 0.85)
      return `rgba(${Math.round(L)},${Math.round(L * 0.04)},0,${a})`
    }
    return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`
  }

  render(cam: SkyCamera, timeSec: number, motion: boolean) {
    const s = this.scene
    if (!s || !this.img) return
    const ctx = this.ctx
    const b = this.basis(cam)
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.drawAtmosphere(s, b, timeSec)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(this.atmo, 0, 0, this.bw * this.down, this.bh * this.down)
    this.hits = []
    this.drawDeepSky(s, b)
    if (s.showFigures) this.drawFigures(s, b)
    this.drawStars(s, b, timeSec, motion)
    this.drawSolar(s, b)
    this.drawGrid(cam, b)
    this.drawTargets(s, b)
  }

  // Pass 1 ── atmosphere, Milky Way, clouds, terrain (per low-res pixel)
  private drawAtmosphere(s: SkyScene, b: ReturnType<SkyRenderer['basis']>, t: number) {
    const img = this.img!
    const data = img.data
    const v = s.variables
    const lp = (v.lightPollutionLevel - 1) / 9
    const moonG = (v.moonGlowLevel - 1) / 9
    const trans = (10 - v.transparencyLevel) / 9
    const haze = (v.humidityHazeLevel - 1) / 9
    const cloud = (v.cloudinessLevel - 1) / 9
    const scatter = 1 + haze * 1.4 + trans * 0.8

    // Twilight base color from Sun altitude.
    const sa = s.sun.alt
    const tw = smooth(-18, -4, sa) // 0 night → 1 bright twilight
    const day = smooth(-4, 6, sa)
    const base = [3 + 22 * tw + 80 * day, 5 + 34 * tw + 130 * day, 12 + 70 * tw + 200 * day]
    const sunDir = altAzToHor(sa, s.sun.az)
    const moonDir = altAzToHor(s.moon.alt, s.moon.az)
    const moonUp = s.moon.alt > -2

    const mwVis = clamp(1 - lp * 1.25 - moonG * 0.9 - trans * 0.5 - haze * 0.3 - tw * 1.5, 0, 1)
    const cloudGate = clamp(cloud * 6, 0, 1)
    const thresh = 1 - cloud * 1.02
    const drift = t * 0.012
    // Cloud underside lighting: city glow (orange), Moon (silver), twilight.
    const cityR = 255 * lp, cityG = 150 * lp, cityB = 85 * lp
    const cloudBase = [6 + base[0] * 0.6 + cityR * 0.36 + 42 * moonG + 60 * tw, 7 + base[1] * 0.6 + cityG * 0.36 + 48 * moonG + 62 * tw, 10 + base[2] * 0.5 + cityB * 0.36 + 60 * moonG + 70 * tw]

    const sx = this.down
    const G = s.horToGal.rot
    let p = 0
    let ci = 0
    for (let j = 0; j < this.bh; j++) {
      const yy = -((j + 0.5) * sx - this.h / 2) / b.F
      for (let i = 0; i < this.bw; i++, p += 4, ci++) {
        const xx = ((i + 0.5) * sx - this.w / 2) / b.F
        let dx = b.f[0] + b.r[0] * xx + b.u[0] * yy
        let dy = b.f[1] + b.r[1] * xx + b.u[1] * yy
        let dz = b.f[2] + b.r[2] * xx + b.u[2] * yy
        const n = 1 / Math.hypot(dx, dy, dz)
        dx *= n
        dy *= n
        dz *= n
        const alt = Math.asin(dz) / DEG
        let az = Math.atan2(-dy, dx) / DEG
        if (az < 0) az += 360
        let R: number, Gc: number, B: number
        this.cloudBuf[ci] = 0

        const ground = horizonProfile(az)
        if (alt < ground) {
          // Terrain: near-black, faintly lit by skyglow and Moon at the top edge.
          const edge = Math.exp(-(ground - alt) / 1.2)
          const amb = 0.5 + lp * 10 + moonG * 8 + tw * 12 + day * 40
          R = 2 + amb * 0.55 + edge * (cityR * 0.12)
          Gc = 3 + amb * 0.6 + edge * (cityG * 0.12)
          B = 5 + amb * 0.75 + edge * (cityB * 0.1)
          this.cloudBuf[ci] = 1
        } else {
          const h = Math.exp(-Math.max(0, alt) / 11) // horizon weighting
          const h2 = Math.exp(-Math.max(0, alt) / 28)
          R = base[0]
          Gc = base[1]
          B = base[2]
          // Twilight glow toward the Sun's azimuth.
          if (tw > 0) {
            const cs = dx * sunDir[0] + dy * sunDir[1] + dz * sunDir[2]
            const g = tw * (0.5 + 0.5 * cs) * h2
            R += 120 * g
            Gc += 70 * g
            B += 40 * g
          }
          // Light pollution: sodium/LED dome, scattered more in hazy air.
          const glow = Math.pow(lp, 1.25) * (0.12 + 0.88 * h) * scatter
          R += cityR * 0.34 * glow + lp * 9
          Gc += cityG * 0.4 * glow + lp * 10
          B += cityB * 0.5 * glow + lp * 14
          // Moon scatter halo (directional).
          if (moonUp && moonG > 0) {
            const cm = clamp(dx * moonDir[0] + dy * moonDir[1] + dz * moonDir[2], -1, 1)
            const sep = Math.acos(cm)
            const m = moonG * (0.07 + 0.55 * Math.exp(-sep / 0.22) + 0.22 * Math.exp(-sep / 0.9) + 0.1 * h) * (0.75 + scatter * 0.25)
            R += 58 * m
            Gc += 82 * m
            B += 138 * m
          }
          // Haze / extinction: low-altitude milky veil.
          const veil = (haze * 0.65 + trans * 0.45) * h
          R += (14 + lp * 40) * veil
          Gc += (16 + lp * 30) * veil
          B += (22 + lp * 22) * veil
          // Milky Way.
          if (mwVis > 0.01) {
            const gx = G[0][0] * dx + G[1][0] * dy + G[2][0] * dz
            const gy = G[0][1] * dx + G[1][1] * dy + G[2][1] * dz
            const gz = G[0][2] * dx + G[1][2] * dy + G[2][2] * dz
            const bl = Math.asin(clamp(gz, -1, 1))
            const l = Math.atan2(gy, gx)
            const core = Math.exp(-(l * l) / 0.9)
            const width = 0.1 + 0.07 * core
            const band = Math.exp(-(bl * bl) / (width * width))
            if (band > 0.02) {
              const mottle = fbm(l * 5 + 20, bl * 14 + 20, 3)
              const lane = 1 - 0.6 * smooth(0.55, 0.8, fbm(l * 3.1 + 7, bl * 22, 2)) * Math.exp(-(bl * bl) / 0.004)
              const ext = smooth(0, 25, alt)
              const mw = band * (0.3 + 0.7 * core) * (0.55 + 0.6 * mottle) * lane * mwVis * ext
              R += 58 * mw
              Gc += 60 * mw
              B += 70 * mw
            }
          }
          // Clouds on a curved deck above the observer.
          if (cloudGate > 0) {
            const k = 1 / (dz + 0.12)
            const u = dx * k * 1.3 + drift
            const w = dy * k * 1.3 + drift * 0.35
            const nz = fbm(u, w, 4)
            let dens = smooth(thresh - 0.12, thresh + 0.28, nz) * cloudGate
            dens = Math.min(1, dens + Math.max(0, cloud - 0.85) * 4)
            // Thicker toward the horizon (looking through more cloud).
            dens = Math.min(1, dens * (1 + h2 * 0.6))
            if (dens > 0) {
              const shade = 0.7 + 0.45 * fbm(u * 2.3 + 5, w * 2.3, 2)
              R = R * (1 - dens) + cloudBase[0] * shade * dens
              Gc = Gc * (1 - dens) + cloudBase[1] * shade * dens
              B = B * (1 - dens) + cloudBase[2] * shade * dens
            }
            this.cloudBuf[ci] = dens
          }
        }
        // Dither to avoid banding in dark gradients.
        const dn = (hash2(i, j) - 0.5) * 2.2
        if (this.red) {
          const L = 0.3 * R + 0.59 * Gc + 0.11 * B
          // Dimmed as well as red-shifted: dark adaptation cares about brightness too.
          data[p] = clamp(L * 0.6 + dn, 0, 255)
          data[p + 1] = clamp(L * 0.02, 0, 255)
          data[p + 2] = 0
        } else {
          data[p] = clamp(R + dn, 0, 255)
          data[p + 1] = clamp(Gc + dn, 0, 255)
          data[p + 2] = clamp(B + dn, 0, 255)
        }
        data[p + 3] = 255
      }
    }
    this.atmoCtx.putImageData(img, 0, 0)
  }

  // Pass 1b ── deep-sky objects as soft procedural sprites (glow for nebulae/galaxies, seeded
  // star swarms for clusters). Brightness follows magnitude vs. tonight's limiting magnitude.
  private drawDeepSky(s: SkyScene, b: ReturnType<SkyRenderer['basis']>) {
    const ctx = this.ctx
    const pxPerDeg = b.F * DEG
    const fovDeg = (2 * Math.atan(this.h / 2 / b.F)) / DEG
    const lim = limitingMagnitude(s.variables) - smooth(-18, -8, s.sun.alt) * 4 + clamp(Math.log2(70 / Math.max(4, fovDeg)), 0, 3) * 0.9
    ctx.globalCompositeOperation = 'lighter'
    for (const tg of s.targets) {
      if (tg.alt < 0 || tg.type === 'planet' || tg.type === 'moon' || tg.type === 'double-star') continue
      const rx = (tg.sizeArcmin[0] / 120) * pxPerDeg
      const ry = (tg.sizeArcmin[1] / 120) * pxPerDeg
      if (rx < 2.5) continue
      const p = this.project(altAzToHor(tg.alt, tg.az), b)
      if (!p || p[0] < -rx || p[0] > this.w + rx || p[1] < -rx || p[1] > this.h + rx) continue
      const occl = 1 - this.cloudAt(p[0], p[1]) * 0.95
      // Extended objects lose more to sky brightness than their integrated magnitude suggests.
      const surfacePenalty = Math.log10(Math.max(1, tg.sizeArcmin[0] * tg.sizeArcmin[1])) * 0.9
      const vis = clamp((lim + 1.5 - tg.mag - surfacePenalty) / 4, 0, 1) * occl
      if (vis <= 0.02) continue
      let seed = 0
      for (let i = 0; i < tg.id.length; i++) seed = (seed * 31 + tg.id.charCodeAt(i)) >>> 0
      const rnd = mulberry32(seed)
      if (tg.type === 'open-cluster' || tg.type === 'globular' || tg.type === 'star-cloud') {
        const n = tg.type === 'globular' ? 140 : tg.type === 'star-cloud' ? 220 : 60
        if (tg.type === 'globular') this.glow(p[0], p[1], rx * 0.6, ry * 0.6, [255, 238, 210], 0.55 * vis)
        for (let i = 0; i < n; i++) {
          const r = tg.type === 'globular' ? Math.pow(rnd(), 1.8) : Math.sqrt(rnd())
          const a = rnd() * Math.PI * 2
          const x = p[0] + Math.cos(a) * r * rx
          const y = p[1] + Math.sin(a) * r * ry
          const m = rnd()
          const sz = 0.6 + Math.pow(m, 4) * 1.6
          ctx.fillStyle = this.col(m > 0.85 ? 200 : 240, m > 0.85 ? 220 : 236, 255, vis * (0.35 + 0.65 * m))
          ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz)
        }
        continue
      }
      const color: [number, number, number] =
        tg.type === 'emission' ? [235, 110, 140] : tg.type === 'snr' ? [200, 140, 230] : tg.type === 'planetary' ? [110, 225, 215] : tg.type === 'reflection' ? [120, 160, 255] : [255, 236, 214]
      this.glow(p[0], p[1], rx, ry, color, (tg.type === 'galaxy' ? 0.5 : 0.42) * vis, tg.type === 'galaxy' ? (rnd() - 0.5) * Math.PI : 0)
      if (tg.type === 'galaxy') this.glow(p[0], p[1], rx * 0.22, ry * 0.3, [255, 244, 228], 0.6 * vis)
      if (tg.type === 'emission' || tg.type === 'snr') {
        // Filaments: a few offset lobes so nebulae are not perfect ellipses.
        for (let i = 0; i < 4; i++) this.glow(p[0] + (rnd() - 0.5) * rx, p[1] + (rnd() - 0.5) * ry, rx * (0.3 + rnd() * 0.4), ry * (0.3 + rnd() * 0.4), color, 0.25 * vis)
      }
    }
    ctx.globalCompositeOperation = 'source-over'
  }

  private glow(x: number, y: number, rx: number, ry: number, c: [number, number, number], a: number, rot = 0) {
    const ctx = this.ctx
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.scale(1, Math.max(0.1, ry / Math.max(0.1, rx)))
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
    g.addColorStop(0, this.col(c[0], c[1], c[2], a))
    g.addColorStop(0.45, this.col(c[0], c[1], c[2], a * 0.35))
    g.addColorStop(1, this.col(c[0], c[1], c[2], 0))
    ctx.fillStyle = g
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2)
    ctx.restore()
  }

  private cloudAt(x: number, y: number): number {
    const i = clamp(Math.floor(x / this.down), 0, this.bw - 1)
    const j = clamp(Math.floor(y / this.down), 0, this.bh - 1)
    return this.cloudBuf[j * this.bw + i] ?? 0
  }

  // Pass 2 ── stars
  private drawStars(s: SkyScene, b: ReturnType<SkyRenderer['basis']>, t: number, motion: boolean) {
    const ctx = this.ctx
    const v = s.variables
    const lim = limitingMagnitude(v) - smooth(-18, -8, s.sun.alt) * 4
    const k = 0.18 + ((10 - v.transparencyLevel) / 9) * 0.3 + ((v.humidityHazeLevel - 1) / 9) * 0.2
    const turb = (10 - v.seeingLevel) / 9
    // Zooming in reveals fainter stars (like a binocular view), capped.
    const fovDeg = (2 * Math.atan(this.h / 2 / b.F)) / DEG
    const zoomGain = clamp(Math.log2(70 / Math.max(4, fovDeg)), 0, 3) * 0.6
    const limit = lim + zoomGain
    ctx.globalCompositeOperation = 'lighter'
    for (const st of this.stars) {
      const d = st.hor
      if (d[2] < -0.02) continue
      const alt = Math.asin(d[2]) / DEG
      const pr = this.project(d, b)
      if (!pr) continue
      const [x, y] = pr
      if (x < -10 || y < -10 || x > this.w + 10 || y > this.h + 10) continue
      let az = Math.atan2(-d[1], d[0]) / DEG
      if (az < 0) az += 360
      if (alt < horizonProfile(az)) continue
      const airmass = 1 / Math.max(0.06, Math.sin((alt + 244 / (165 + 47 * Math.pow(Math.max(alt, 0.1), 1.1))) * DEG))
      const mEff = st.mag + k * (airmass - 1)
      const over = limit - mEff
      if (over <= 0) continue
      const occl = 1 - this.cloudAt(x, y) * 0.97
      if (occl <= 0.03) continue
      let a = clamp(over / 2.2, 0, 1) * occl
      // Scintillation: stronger with bad seeing and near the horizon.
      if (motion && turb > 0.05) {
        const amp = turb * (0.18 + 0.5 * Math.exp(-alt / 25))
        a *= 1 - amp * (0.5 + 0.5 * Math.sin(t * (7 + (st.phase % 3) * 3) + st.phase))
      }
      const rBase = 0.55 + Math.max(0, 3.2 - mEff) * 0.42
      const r = rBase * (1 + turb * 0.55)
      const [cr, cg, cb] = STAR_RGB[st.color]
      if (r > 1.25) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2)
        g.addColorStop(0, this.col(cr, cg, cb, a))
        g.addColorStop(0.28, this.col(cr, cg, cb, a * 0.55))
        g.addColorStop(1, this.col(cr, cg, cb, 0))
        ctx.fillStyle = g
        ctx.fillRect(x - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4)
      } else {
        ctx.fillStyle = this.col(cr, cg, cb, a)
        ctx.fillRect(x - r, y - r, r * 2, r * 2)
      }
    }
    ctx.globalCompositeOperation = 'source-over'
  }

  private drawFigures(s: SkyScene, b: ReturnType<SkyRenderer['basis']>) {
    const ctx = this.ctx
    const fade = clamp(1 - (s.variables.cloudinessLevel - 1) / 12, 0.25, 1)
    ctx.strokeStyle = this.col(110, 150, 230, 0.22 * fade)
    ctx.lineWidth = 1
    ctx.beginPath()
    for (const [a, c] of FIGURES) {
      const A = this.starByName.get(a)
      const C = this.starByName.get(c)
      if (!A || !C || A.hor[2] < 0 || C.hor[2] < 0) continue
      const pa = this.project(A.hor, b)
      const pc = this.project(C.hor, b)
      if (!pa || !pc) continue
      const off = (p: [number, number]) => p[0] < -this.w * 0.5 || p[0] > this.w * 1.5 || p[1] < -this.h * 0.5 || p[1] > this.h * 1.5
      if (off(pa) || off(pc)) continue
      // Shorten line ends so they don't touch the stars.
      const dx = pc[0] - pa[0]
      const dy = pc[1] - pa[1]
      const len = Math.hypot(dx, dy)
      if (len < 14 || len > this.w * 1.5) continue
      const g = 6 / len
      ctx.moveTo(pa[0] + dx * g, pa[1] + dy * g)
      ctx.lineTo(pc[0] - dx * g, pc[1] - dy * g)
    }
    ctx.stroke()
  }

  // Pass 3 ── Moon and planets
  private drawSolar(s: SkyScene, b: ReturnType<SkyRenderer['basis']>) {
    const ctx = this.ctx
    // Moon
    if (s.moon.alt > horizonProfile(s.moon.az) - 0.3) {
      const md = altAzToHor(s.moon.alt, s.moon.az)
      const p = this.project(md, b)
      if (p) {
        const rad = Math.max(5, b.F * Math.tan(0.26 * DEG))
        const occl = 1 - this.cloudAt(p[0], p[1]) * 0.75
        // Bright limb faces the Sun: direction on screen toward the Sun.
        const sd = altAzToHor(s.sun.alt, s.sun.az)
        const sx = sd[0] * b.r[0] + sd[1] * b.r[1] + sd[2] * b.r[2]
        const sy = sd[0] * b.u[0] + sd[1] * b.u[1] + sd[2] * b.u[2]
        const ang = Math.atan2(-sy, sx)
        const k = s.moon.illumination
        ctx.save()
        ctx.translate(p[0], p[1])
        ctx.rotate(ang)
        const halo = ctx.createRadialGradient(0, 0, rad, 0, 0, rad * 5)
        halo.addColorStop(0, this.col(200, 214, 240, 0.25 * k * occl))
        halo.addColorStop(1, this.col(200, 214, 240, 0))
        ctx.fillStyle = halo
        ctx.fillRect(-rad * 5, -rad * 5, rad * 10, rad * 10)
        ctx.fillStyle = this.col(26, 30, 40, occl)
        ctx.beginPath()
        ctx.arc(0, 0, rad, 0, Math.PI * 2)
        ctx.fill()
        // Lit part: half disk toward +x, plus/minus terminator ellipse.
        ctx.fillStyle = this.col(236, 238, 230, occl)
        ctx.beginPath()
        ctx.arc(0, 0, rad, -Math.PI / 2, Math.PI / 2, false)
        const tx = rad * (1 - 2 * k) // terminator x semi-axis (signed)
        ctx.ellipse(0, 0, Math.abs(tx), rad, 0, Math.PI / 2, -Math.PI / 2, tx > 0)
        ctx.fill()
        ctx.restore()
        this.hits.push({ id: 'moon', x: p[0], y: p[1], r: rad + 4 })
        this.label('Moon', p[0], p[1] + rad + 14, 0.85)
      }
    }
    for (const pl of s.planets) {
      if (pl.alt < horizonProfile(pl.az)) continue
      const p = this.project(altAzToHor(pl.alt, pl.az), b)
      if (!p) continue
      const occl = 1 - this.cloudAt(p[0], p[1]) * 0.95
      const r = clamp(2.6 - pl.mag * 0.45, 1.6, 4.2)
      const c: [number, number, number] = pl.name === 'Mars' ? [255, 170, 120] : pl.name === 'Saturn' ? [250, 228, 180] : pl.name === 'Neptune' || pl.name === 'Uranus' ? [170, 220, 255] : [255, 248, 230]
      const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 4)
      g.addColorStop(0, this.col(...c, occl))
      g.addColorStop(0.3, this.col(...c, 0.5 * occl))
      g.addColorStop(1, this.col(...c, 0))
      ctx.fillStyle = g
      ctx.fillRect(p[0] - r * 4, p[1] - r * 4, r * 8, r * 8)
      this.hits.push({ id: pl.id, x: p[0], y: p[1], r: 12 })
      this.label(pl.name, p[0] + 9, p[1] - 8, 0.8, 'left')
    }
  }

  private label(text: string, x: number, y: number, alpha: number, align: CanvasTextAlign = 'center', strong = false) {
    const ctx = this.ctx
    ctx.font = `${strong ? 600 : 500} 11px var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif`
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillStyle = this.col(0, 0, 0, 0.55 * alpha)
    ctx.fillText(text, x + 0.5, y + 1)
    ctx.fillStyle = strong ? this.col(255, 255, 255, alpha) : this.col(196, 210, 240, alpha)
    ctx.fillText(text, x, y)
  }

  // Pass 4 ── horizon grid & cardinal ring
  private drawGrid(cam: SkyCamera, b: ReturnType<SkyRenderer['basis']>) {
    const ctx = this.ctx
    // Altitude rings at 30° and 60° (dashed, very faint).
    ctx.setLineDash([2, 6])
    ctx.strokeStyle = this.col(120, 150, 210, 0.16)
    for (const ring of [30, 60]) {
      ctx.beginPath()
      let pen = false
      for (let az = 0; az <= 360; az += 2) {
        const p = this.project(altAzToHor(ring, az), b)
        if (!p) {
          pen = false
          continue
        }
        if (pen) ctx.lineTo(p[0], p[1])
        else ctx.moveTo(p[0], p[1])
        pen = true
      }
      ctx.stroke()
    }
    ctx.setLineDash([])
    // Cardinal + intercardinal labels just above the terrain.
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
    for (let i = 0; i < 8; i++) {
      const az = i * 45
      const p = this.project(altAzToHor(horizonProfile(az) + 1.2, az), b)
      if (!p || p[0] < 0 || p[0] > this.w) continue
      const major = i % 2 === 0
      ctx.font = `${major ? 600 : 500} ${major ? 13 : 11}px var(--font-geist-mono), ui-monospace, monospace`
      ctx.textAlign = 'center'
      ctx.fillStyle = major ? this.col(239, 243, 255, 0.92) : this.col(150, 170, 210, 0.75)
      ctx.fillText(names[i], p[0], Math.min(p[1], this.h - 12))
    }
    // Small ticks every 15°.
    ctx.strokeStyle = this.col(150, 170, 210, 0.35)
    ctx.beginPath()
    for (let az = 0; az < 360; az += 15) {
      if (az % 45 === 0) continue
      const p = this.project(altAzToHor(horizonProfile(az) + 0.6, az), b)
      if (!p) continue
      ctx.moveTo(p[0], p[1] - 4)
      ctx.lineTo(p[0], p[1] + 2)
    }
    ctx.stroke()
    void cam
  }

  private drawTargets(s: SkyScene, b: ReturnType<SkyRenderer['basis']>) {
    const ctx = this.ctx
    for (const tg of s.targets) {
      if (tg.alt < 0 || tg.type === 'planet' || tg.type === 'moon') continue
      const p = this.project(altAzToHor(tg.alt, tg.az), b)
      if (!p || p[0] < -40 || p[0] > this.w + 40 || p[1] < -40 || p[1] > this.h + 40) continue
      const selected = tg.id === s.selectedId
      const pxPerDeg = b.F * DEG
      const rx = Math.max(7, (tg.sizeArcmin[0] / 120) * pxPerDeg)
      const ry = Math.max(7, (tg.sizeArcmin[1] / 120) * pxPerDeg)
      ctx.strokeStyle = selected ? this.col(96, 150, 255, 0.95) : this.col(150, 180, 240, 0.5)
      ctx.lineWidth = selected ? 1.5 : 1
      ctx.beginPath()
      ctx.ellipse(p[0], p[1], rx, ry, 0, 0, Math.PI * 2)
      ctx.stroke()
      this.hits.push({ id: tg.id, x: p[0], y: p[1], r: Math.max(rx, ry) + 4 })
      if (selected || tg.rank < 10) this.label(tg.name, p[0], p[1] - ry - 9, selected ? 1 : 0.7, 'center', selected)
      if (selected && s.frame) this.drawFrame(p[0], p[1], s.frame, pxPerDeg)
    }
    // Frame around selected planet/Moon too.
    const sel = s.targets.find((t) => t.id === s.selectedId && (t.type === 'planet' || t.type === 'moon'))
    if (sel && s.frame && sel.alt > 0) {
      const p = this.project(altAzToHor(sel.alt, sel.az), b)
      if (p) this.drawFrame(p[0], p[1], s.frame, b.F * DEG)
    }
  }

  private drawFrame(x: number, y: number, frame: NonNullable<SkyScene['frame']>, pxPerDeg: number) {
    const ctx = this.ctx
    const fw = frame.w * pxPerDeg
    const fh = frame.h * pxPerDeg
    if (fw < 6 || fw > this.w * 3) return
    ctx.strokeStyle = this.col(37, 99, 235, 0.95)
    ctx.lineWidth = 1.5
    ctx.setLineDash([])
    if (frame.circular) {
      ctx.beginPath()
      ctx.arc(x, y, fw / 2, 0, Math.PI * 2)
      ctx.stroke()
    } else {
      // Corner brackets read as a camera frame without hiding the object.
      const L = Math.min(fw, fh) * 0.18
      const x0 = x - fw / 2
      const y0 = y - fh / 2
      ctx.beginPath()
      for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x0 + fw, y0, -1, 1], [x0, y0 + fh, 1, -1], [x0 + fw, y0 + fh, -1, -1]] as const) {
        ctx.moveTo(cx, cy + sy * L)
        ctx.lineTo(cx, cy)
        ctx.lineTo(cx + sx * L, cy)
      }
      ctx.stroke()
      ctx.strokeStyle = this.col(37, 99, 235, 0.3)
      ctx.lineWidth = 1
      ctx.strokeRect(x0, y0, fw, fh)
    }
  }
}

/** Screen → horizontal direction helper for drag math (inverse of the projection, CSS px). */
export function screenDelta(cam: SkyCamera, heightPx: number, dxPx: number, dyPx: number) {
  const degPerPx = cam.fov / heightPx
  const scale = 1 / Math.max(0.25, Math.cos(cam.alt * DEG))
  return { daz: -dxPx * degPerPx * Math.min(scale, 3), dalt: dyPx * degPerPx }
}

export { horToAltAz }
