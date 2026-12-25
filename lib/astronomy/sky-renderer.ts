// Procedural, script-driven sky compositor (Canvas 2D, zero dependencies).
//
// Every frame is composed from numeric inputs only:
//   • geometry      — camera az/alt/fov, J2000→horizon matrix, Sun/Moon/planet positions
//   • 1–10 levels   — cloudiness, light pollution, seeing, transparency, Moon glow, humidity haze
//
// Passes:
//   1. Atmosphere (per-pixel): twilight, skyglow, Moon scatter, airglow, Milky Way, haze, drifting
//      cloud deck, terrain. Rendered coarse while the camera moves and refined to near screen
//      resolution once it settles, then cached, so the still image is sharp and grain-free.
//   2. Deep-sky objects at real size and angle: survey photos once they are big enough to recognise,
//      and until then (or offline) cached procedural textures (nebula filaments, galaxy disks,
//      planetary rings, cluster stars). Whatever is selected or zoomed in on always shows, even
//      when the eye would not see it from here.
//   3. Real stars (5,044 to V≈6.5, d3-celestial; to 11 from Tycho-2 when zoomed in) with B–V colour, magnitude-scaled point-spread
//      function, airmass extinction, scintillation and cloud occlusion.
//   4. Moon and planets: spacecraft photos at true size, tilt and phase; planets are points until
//      they are big enough to resolve into disks
//   5. Overlays: constellation figures and names, star names, horizon grid, targets, camera frame.
import type { Visitor } from './visitors'
import type { RotationMatrix } from 'astronomy-engine'
import { faintStars, patchesFor } from '@/lib/sky-planner/faint-stars'
import { BODY_PHOTO, RING_PHOTO } from './body-photos'
import { cutoutField, ObjectPhotos } from './object-photo'
import { SATURN_RING_RATIO, type SolarView } from './framing'
import type { BorderLines } from './borders'
import { horizonAltitude, type Horizon } from './horizon'
import { altAzToHor, eqjVector, horToAltAz, rotate, type Vec3 } from './ephemeris'
import { CONSTELLATIONS, STARS } from './star-catalog'
import { clamp, limitingMagnitude } from './sky-variables'
import type { DeepSkyObject, SkyVariables, TargetType } from './types'

const DEG = Math.PI / 180
/** Half-width on screen (px) from which an object is worth a real photo. */
const PHOTO_FROM = 14
/** Vertical field (degrees) under which the faint stars come in. */
const FAINT_FROM = 12
/** Width across the long and short axis; without a known direction, a circle as wide as the long one. */
const sizeOf = (size: [number, number], pa: number | undefined): [number, number] => (pa == null ? [size[0], size[0]] : size)
/** Canvas angle of an object's long axis, given where north points; east–west when not catalogued. */
const longAxis = (north: number, pa: number | undefined) => north - (pa ?? 90) * DEG

export interface SceneBody {
  id: string
  name: string
  alt: number
  az: number
  /** size, phase, tilt and brightness at the viewing time */
  view: SolarView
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
  /** J2000, hours / degrees */
  ra?: number
  dec?: number
  /** position angle of the long axis, degrees north through east, where catalogued */
  pa?: number
}

export interface SkyScene {
  eqjToHor: RotationMatrix
  horToGal: RotationMatrix
  sun: { alt: number; az: number }
  moon: { alt: number; az: number; view: SolarView }
  planets: SceneBody[]
  /** the Sun, comets, asteroids and satellites */
  visitors?: readonly Visitor[]
  /** id of the visitor picked last, ringed */
  marked?: string | null
  targets: SceneTarget[]
  selectedId: string | null
  /** Instrument field in degrees, drawn around the selected target */
  frame: { w: number; h: number; circular: boolean } | null
  variables: SkyVariables
  showFigures: boolean
  /** optional lines over the sky; only the target rings when absent */
  layers?: { equatorial?: boolean; altaz?: boolean; objects?: boolean }
  /** constellation borders, when that layer is on */
  borders?: BorderLines | null
  /** the visitor's own horizon, drawn in place of the open meadow */
  horizon?: Horizon | null
  /** The full OpenNGC list: faint objects appear as the view zooms in, and can be tapped */
  catalog?: readonly DeepSkyObject[]
  /** A constellation, star pattern or star picked by the user, drawn emphasised */
  highlight?: { lines: readonly (readonly (readonly [number, number])[])[]; point?: readonly [number, number]; name?: string } | null
}

export interface SkyCamera {
  az: number
  alt: number
  /** vertical field of view in degrees */
  fov: number
}

type RGB = readonly [number, number, number]

interface StarRec {
  v: Vec3 // EQJ unit vector
  mag: number
  bin: number
  name: string | null
  hip: number
  phase: number
  hor: Vec3 // per scene
}

interface FigureSeg {
  con: string
  a: Vec3
  b: Vec3
  ha: Vec3
  hb: Vec3
}

interface CatRec {
  o: DeepSkyObject
  v: Vec3
  hor: Vec3
}

interface Hit {
  id: string
  x: number
  y: number
  r: number
  /** 2 = catalogue target, planet or Moon (default); 1 = star; 0 = constellation name */
  p?: number
}

interface SegHit {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
}

interface AtmoBuf {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  img: ImageData
  cloud: Float32Array
  bw: number
  bh: number
  down: number
}

type Basis = { f: Vec3; r: Vec3; u: Vec3; F: number }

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
  return PERM[(PERM[x & 255] + (y & 255)) & 255] / 255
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
  let norm = 0
  for (let i = 0; i < oct; i++) {
    s += amp * valueNoise(x * f, y * f)
    norm += amp
    f *= 2.03
    amp *= 0.5
  }
  return s / norm
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

const seedOf = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Distant tree-line height (deg) at azimuth behind an open meadow, so the horizon reads as a real place. */
export function horizonProfile(az: number): number {
  const a = (az / 360) * 24
  return 0.35 + 1.1 * fbm(a, 3.7, 3) + 0.35 * Math.pow(valueNoise(a * 7, 9.1), 2)
}
const HORIZON = (() => {
  const t = new Float32Array(3600)
  for (let i = 0; i < 3600; i++) t[i] = horizonProfile(i / 10)
  return t
})()

// 4×4 ordered dither (±0.5 level): removes 8-bit banding in dark gradients without visible grain.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47)

// ── star colour ─────────────────────────────────────────────────────────────
/** B–V → perceived RGB (Ballesteros temperature, Helland blackbody fit, softened toward white
 *  because the dark-adapted eye sees star colour only faintly). */
function bvToRgb(bv: number): RGB {
  const T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))
  const t = T / 100
  let r: number, g: number, b: number
  if (t <= 66) {
    r = 255
    g = 99.4708 * Math.log(t) - 161.1196
  } else {
    r = 329.699 * Math.pow(t - 60, -0.1332)
    g = 288.1222 * Math.pow(t - 60, -0.0755)
  }
  if (t >= 66) b = 255
  else if (t <= 19) b = 0
  else b = 138.5177 * Math.log(t - 10) - 305.0448
  const mix = 0.58
  return [255 + (clamp(r, 0, 255) - 255) * mix, 255 + (clamp(g, 0, 255) - 255) * mix, 255 + (clamp(b, 0, 255) - 255) * mix]
}
const BV_BINS = 12
const binOf = (bv: number) => clamp(Math.round(((bv + 0.3) / 2.3) * (BV_BINS - 1)), 0, BV_BINS - 1)
const BIN_RGB: RGB[] = Array.from({ length: BV_BINS }, (_, i) => bvToRgb(-0.3 + (i / (BV_BINS - 1)) * 2.3))
const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`

const PLANET_COLOR: Record<string, RGB> = {
  Mercury: [232, 222, 205],
  Venus: [255, 250, 232],
  Mars: [255, 160, 110],
  Jupiter: [250, 238, 215],
  Saturn: [246, 226, 176],
  Uranus: [175, 228, 235],
  Neptune: [140, 170, 255],
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D unavailable')
  return { c, ctx }
}

// ── renderer ────────────────────────────────────────────────────────────────
export class SkyRenderer {
  private ctx: CanvasRenderingContext2D
  private w = 0
  private h = 0
  private dpr = 1
  private stars: StarRec[] = []
  private segs: FigureSeg[] = []
  private conLabels: { id: string; name: string; rank: number; v: Vec3; hor: Vec3 }[] = []
  private scene: SkyScene | null = null
  private sceneVersion = 0
  private hits: Hit[] = []
  private cat: CatRec[] = []
  private catSrc: readonly DeepSkyObject[] | undefined
  private segHits: SegHit[] = []
  private starSprites: HTMLCanvasElement[] = []
  private dsoSprites = new Map<string, HTMLCanvasElement>()
  /** Height of the ground every 0.1° of azimuth: the meadow, or the visitor's own horizon over it. */
  private ground: Float32Array = HORIZON
  private groundSrc: Horizon | null = null
  private borderSrc: BorderLines | null = null
  private borderV: Vec3[][] = []
  private photos = new Map<string, HTMLCanvasElement[]>()
  private objectPhotos = new ObjectPhotos(() => this.onPhoto?.())
  /** Called when a photo or a patch of faint stars has loaded, so a still view can be drawn again. */
  onPhoto: (() => void) | null = null
  // atmosphere cache
  private bufs = new Map<number, AtmoBuf>()
  private active: AtmoBuf | null = null
  private atmoKey = ''
  private atmoFine = false
  private atmoT = -1

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('Canvas 2D unavailable')
    this.ctx = ctx
    STARS.forEach((s, i) => {
      this.stars.push({ v: eqjVector(s.ra, s.dec), mag: s.mag, bin: binOf(s.bv), name: s.name, hip: s.hip, phase: (i * 2.399) % 6.283, hor: [0, 0, 1] })
    })
    for (const c of CONSTELLATIONS) {
      for (const line of c.lines) {
        for (let i = 1; i < line.length; i++) {
          this.segs.push({ con: c.id, a: eqjVector(line[i - 1][0], line[i - 1][1]), b: eqjVector(line[i][0], line[i][1]), ha: [0, 0, 1], hb: [0, 0, 1] })
        }
      }
      this.conLabels.push({ id: c.id, name: c.name, rank: c.rank, v: eqjVector(c.label[0], c.label[1]), hor: [0, 0, 1] })
    }
    this.starSprites = BIN_RGB.map((c) => this.makeStarSprite(c))
  }

  private makeStarSprite(c: RGB) {
    const S = 64
    const { c: cv, ctx } = makeCanvas(S, S)
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.05, rgba(c, 1))
    g.addColorStop(0.1, rgba(c, 0.55))
    g.addColorStop(0.22, rgba(c, 0.14))
    g.addColorStop(0.5, rgba(c, 0.03))
    g.addColorStop(1, rgba(c, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, S, S)
    return cv
  }

  resize(cssW: number, cssH: number, dpr: number) {
    this.w = Math.max(1, Math.floor(cssW))
    this.h = Math.max(1, Math.floor(cssH))
    this.dpr = Math.min(dpr, 2)
    this.canvas.width = Math.floor(this.w * this.dpr)
    this.canvas.height = Math.floor(this.h * this.dpr)
    this.bufs.clear()
    this.active = null
    this.atmoKey = ''
  }

  private groundAt(az: number) {
    return this.ground[((Math.floor(az * 10) % 3600) + 3600) % 3600]
  }

  setScene(scene: SkyScene) {
    this.scene = scene
    const own = scene.horizon?.length ? scene.horizon : null
    if (own !== this.groundSrc) {
      this.groundSrc = own
      this.ground = own ? HORIZON.map((_, i) => horizonAltitude(own, i / 10)) : HORIZON
    }
    const borders = scene.borders ?? null
    if (borders !== this.borderSrc) {
      this.borderSrc = borders
      this.borderV = (borders ?? []).map((l) => {
        const out: Vec3[] = []
        for (let i = 0; i + 1 < l.length; i += 2) out.push(eqjVector(l[i], l[i + 1]))
        return out
      })
    }
    this.sceneVersion++
    for (const s of this.stars) s.hor = rotate(scene.eqjToHor, s.v)
    for (const g of this.segs) {
      g.ha = rotate(scene.eqjToHor, g.a)
      g.hb = rotate(scene.eqjToHor, g.b)
    }
    for (const l of this.conLabels) l.hor = rotate(scene.eqjToHor, l.v)
    if (scene.catalog !== this.catSrc) {
      this.catSrc = scene.catalog
      this.cat = (scene.catalog ?? []).map((o) => ({ o, v: eqjVector(o.ra, o.dec), hor: [0, 0, 1] as Vec3 }))
    }
    for (const c of this.cat) c.hor = rotate(scene.eqjToHor, c.v)
  }

  /**
   * Id of the object under a CSS-pixel point, if any: a catalogue target, planet or the Moon
   * ("M42", "saturn"), a star ("star:<HIP>") or a constellation ("con:<IAU abbreviation>").
   * Targets win ties; a star wins only when the tap is clearly on it; constellation lines and names
   * are picked only when nothing else is near.
   */
  pick(x: number, y: number): string | null {
    let best: Hit | null = null
    let bestScore = Infinity
    for (const h of this.hits) {
      const p = h.p ?? 2
      const d = Math.hypot(h.x - x, h.y - y)
      const reach = p === 2 ? Math.max(h.r, 18) : p === 1 ? Math.max(h.r, 11) : h.r
      if (d > reach) continue
      const score = d - (p === 2 ? 16 : p === 1 ? 0 : -20)
      if (score < bestScore) {
        best = h
        bestScore = score
      }
    }
    if (best) return best.id
    let seg: SegHit | null = null
    let segD = 9
    for (const g of this.segHits) {
      const dx = g.x2 - g.x1
      const dy = g.y2 - g.y1
      const t = clamp(((x - g.x1) * dx + (y - g.y1) * dy) / Math.max(1e-6, dx * dx + dy * dy), 0, 1)
      const d = Math.hypot(g.x1 + dx * t - x, g.y1 + dy * t - y)
      if (d < segD) {
        seg = g
        segD = d
      }
    }
    return seg?.id ?? null
  }

  /** Canvas position (CSS px) of an alt/az direction for this camera, or null when behind the viewer. */
  screenOf(alt: number, az: number, cam: SkyCamera): [number, number] | null {
    if (this.w < 2) return null
    return this.project(altAzToHor(alt, az), this.basis(cam))
  }

  private basis(cam: SkyCamera): Basis {
    const f = altAzToHor(cam.alt, cam.az)
    const r = altAzToHor(0, cam.az + 90)
    const u: Vec3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
    const F = this.h / 2 / Math.tan((cam.fov * DEG) / 2)
    return { f, r, u, F }
  }

  private project(d: Vec3, b: Basis): [number, number] | null {
    const z = d[0] * b.f[0] + d[1] * b.f[1] + d[2] * b.f[2]
    if (z <= 0.02) return null
    const x = d[0] * b.r[0] + d[1] * b.r[1] + d[2] * b.r[2]
    const y = d[0] * b.u[0] + d[1] * b.u[1] + d[2] * b.u[2]
    return [this.w / 2 + (b.F * x) / z, this.h / 2 - (b.F * y) / z]
  }

  /**
   * Draws one frame. Returns true when the still image is not final yet (the atmosphere was drawn
   * coarse because the camera moved), so the caller should schedule another frame to refine it.
   */
  render(cam: SkyCamera, timeSec: number, motion: boolean): boolean {
    const s = this.scene
    if (!s || this.w < 2) return false
    const ctx = this.ctx
    const b = this.basis(cam)
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)

    const key = `${cam.az.toFixed(3)}|${cam.alt.toFixed(3)}|${cam.fov.toFixed(3)}|${this.sceneVersion}`
    const cloudy = s.variables.cloudinessLevel > 1
    let wantsMore = false
    if (key !== this.atmoKey) {
      // Moving: a quick coarse pass keeps dragging at full frame rate.
      this.drawAtmosphere(s, b, timeSec, this.buf(Math.max(5, Math.round(Math.sqrt((this.w * this.h) / 26000)))), 3)
      this.atmoKey = key
      this.atmoFine = false
      wantsMore = true
    } else if (!this.atmoFine || (cloudy && motion && timeSec - this.atmoT > 0.5)) {
      // Settled: refine to ~1.5 CSS px per sample (sharp cloud edges), then only re-run for drifting clouds.
      this.drawAtmosphere(s, b, timeSec, this.buf(Math.max(1.5, Math.round(Math.sqrt((this.w * this.h) / 300000) * 2) / 2)), 5)
      this.atmoFine = true
      this.atmoT = timeSec
    }
    const a = this.active!
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(a.canvas, 0, 0, a.bw * a.down, a.bh * a.down)

    this.hits = []
    this.segHits = []
    this.drawDeepSky(s, b)
    if (s.layers?.equatorial) this.drawEquatorial(s, b)
    if (this.borderV.length) this.drawBorders(s, b)
    if (s.showFigures) this.drawFigures(s, b)
    if (s.highlight) this.drawHighlight(s.highlight, s, b)
    this.drawStars(s, b, timeSec, motion)
    this.drawSolar(s, b)
    if (s.visitors) this.drawVisitors(s, s.visitors, b)
    this.drawGround(s, b, cam)
    this.drawGrid(b, !!s.layers?.altaz)
    if (s.layers?.objects !== false) this.drawCatalog(s, b)
    this.drawTargets(s, b)
    return wantsMore
  }

  private buf(down: number): AtmoBuf {
    let a = this.bufs.get(down)
    if (!a) {
      const bw = Math.ceil(this.w / down)
      const bh = Math.ceil(this.h / down)
      const { c, ctx } = makeCanvas(bw, bh)
      a = { canvas: c, ctx, img: ctx.createImageData(bw, bh), cloud: new Float32Array(bw * bh), bw, bh, down }
      this.bufs.set(down, a)
    }
    return a
  }

  // Pass 1 ── atmosphere, Milky Way, clouds, terrain (per sample)
  private drawAtmosphere(s: SkyScene, b: Basis, t: number, buf: AtmoBuf, oct: number) {
    this.active = buf
    const data = buf.img.data
    const v = s.variables
    const lp = (v.lightPollutionLevel - 1) / 9
    const moonG = (v.moonGlowLevel - 1) / 9
    const trans = (10 - v.transparencyLevel) / 9
    const haze = (v.humidityHazeLevel - 1) / 9
    const cloud = (v.cloudinessLevel - 1) / 9
    const scatter = 1 + haze * 1.4 + trans * 0.8

    // Twilight base colour from Sun altitude.
    const sa = s.sun.alt
    const tw = smooth(-18, -4, sa) // 0 night → 1 bright twilight
    const day = smooth(-4, 6, sa)
    const base = [2.5 + 22 * tw + 80 * day, 4 + 34 * tw + 130 * day, 10 + 70 * tw + 200 * day]
    const sunDir = altAzToHor(sa, s.sun.az)
    const moonDir = altAzToHor(s.moon.alt, s.moon.az)
    const moonUp = s.moon.alt > -2
    const dark = (1 - lp) * (1 - tw) * (1 - moonG * 0.7)

    const mwVis = clamp(1 - lp * 1.25 - moonG * 0.9 - trans * 0.5 - haze * 0.3 - tw * 1.5, 0, 1)
    const cloudGate = clamp(cloud * 6, 0, 1)
    const thresh = 1 - cloud * 1.02
    const drift = t * 0.012
    // Cloud underside lighting: city glow (sodium/LED), Moon (silver), twilight.
    const cityR = 255 * lp, cityG = 150 * lp, cityB = 85 * lp
    const cloudBase = [6 + base[0] * 0.6 + cityR * 0.36 + 42 * moonG + 60 * tw, 7 + base[1] * 0.6 + cityG * 0.36 + 48 * moonG + 62 * tw, 10 + base[2] * 0.5 + cityB * 0.36 + 60 * moonG + 70 * tw]

    const sx = buf.down
    const G = s.horToGal.rot
    const cl = buf.cloud
    let p = 0
    let ci = 0
    for (let j = 0; j < buf.bh; j++) {
      const yy = -((j + 0.5) * sx - this.h / 2) / b.F
      for (let i = 0; i < buf.bw; i++, p += 4, ci++) {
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
        cl[ci] = 0

        const ground = this.groundAt(az)
        if (alt < ground - 1.2) {
          // Terrain body (the vector ground pass draws the actual horizon edge and grass): near-black, faintly lit by skyglow and Moon at the top edge.
          const edge = Math.exp(-(ground - alt) / 1.2)
          const amb = 0.5 + lp * 10 + moonG * 8 + tw * 12 + day * 40
          R = 2 + amb * 0.55 + edge * (cityR * 0.12)
          Gc = 3 + amb * 0.6 + edge * (cityG * 0.12)
          B = 5 + amb * 0.75 + edge * (cityB * 0.1)
          cl[ci] = 1
        } else {
          const h = Math.exp(-Math.max(0, alt) / 11) // horizon weighting
          const h2 = Math.exp(-Math.max(0, alt) / 28)
          R = base[0]
          Gc = base[1]
          B = base[2]
          // Natural airglow: faint green-grey band 10–20° up, only noticeable at dark sites.
          const ag = dark * Math.exp(-((alt - 12) * (alt - 12)) / 260)
          R += 2.2 * ag
          Gc += 4.2 * ag
          B += 3 * ag
          if (tw > 0) {
            const cs = dx * sunDir[0] + dy * sunDir[1] + dz * sunDir[2]
            const g = tw * (0.5 + 0.5 * cs) * h2
            R += 120 * g
            Gc += 70 * g
            B += 40 * g
          }
          // Light pollution dome, scattered more in hazy air.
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
          // Milky Way: galactic-longitude brightness profile (bright Sagittarius core, Scutum and
          // Cygnus star clouds, faint anticentre), mottled star clouds and the Great Rift dust lanes.
          if (mwVis > 0.01) {
            const gx = G[0][0] * dx + G[1][0] * dy + G[2][0] * dz
            const gy = G[0][1] * dx + G[1][1] * dy + G[2][1] * dz
            const gz = G[0][2] * dx + G[1][2] * dy + G[2][2] * dz
            const bl = Math.asin(clamp(gz, -1, 1))
            const l = Math.atan2(gy, gx)
            const core = Math.exp(-(l * l) / 0.55)
            const cyg = Math.exp(-((l - 1.35) * (l - 1.35)) / 0.12)
            const sct = Math.exp(-((l - 0.47) * (l - 0.47)) / 0.03)
            const width = 0.085 + 0.08 * core + 0.02 * cyg
            const bb = bl + 0.012 * Math.sin(l * 3)
            const band = Math.exp(-(bb * bb) / (width * width))
            if (band > 0.015) {
              const mottle = fbm(l * 6 + 20, bl * 16 + 20, oct)
              const grainy = oct > 3 ? 0.85 + 0.3 * valueNoise(l * 90, bl * 90) : 1
              // Great Rift: dark lane just north of the plane from Cygnus (l≈80°) to Sagittarius.
              const riftZone = smooth(-0.6, -0.1, l) * (1 - smooth(1.4, 1.6, l))
              const riftShape = Math.exp(-((bl - 0.025) * (bl - 0.025)) / 0.0009)
              const rift = 1 - 0.75 * riftZone * riftShape * (0.55 + 0.45 * fbm(l * 9, bl * 30 + 3, 3))
              const lanes = 1 - 0.45 * smooth(0.5, 0.78, fbm(l * 4.1 + 7, bl * 26, oct > 3 ? 3 : 2)) * Math.exp(-(bl * bl) / 0.006)
              const ext = smooth(0, 25, alt)
              const prof = 0.28 + 0.75 * core + 0.35 * cyg + 0.35 * sct
              const mw = band * prof * (0.5 + 0.7 * mottle) * grainy * rift * lanes * mwVis * ext
              const warm = core * 0.6
              R += (52 + 14 * warm) * mw
              Gc += (54 + 6 * warm) * mw
              B += (66 - 8 * warm) * mw
            }
          }
          // Clouds on a curved deck above the observer.
          if (cloudGate > 0) {
            const k = 1 / (dz + 0.12)
            const u = dx * k * 1.3 + drift
            const w = dy * k * 1.3 + drift * 0.35
            const nz = fbm(u, w, oct + 1)
            let dens = smooth(thresh - 0.1, thresh + 0.24, nz) * cloudGate
            // Fine pass: small-scale wisps and ragged edges.
            if (oct > 3 && dens > 0) dens *= 0.78 + 0.34 * fbm(u * 9 + 3.1, w * 9 - 1.7, 3)
            dens = Math.min(1, dens + Math.max(0, cloud - 0.85) * 4)
            dens = Math.min(1, dens * (1 + h2 * 0.6))
            if (dens > 0) {
              const shade = 0.7 + 0.45 * fbm(u * 2.3 + 5, w * 2.3, oct > 3 ? 3 : 2)
              R = R * (1 - dens) + cloudBase[0] * shade * dens
              Gc = Gc * (1 - dens) + cloudBase[1] * shade * dens
              B = B * (1 - dens) + cloudBase[2] * shade * dens
            }
            cl[ci] = dens
          }
        }
        const dn = BAYER[(j & 3) * 4 + (i & 3)]
        data[p] = clamp(R + dn, 0, 255)
        data[p + 1] = clamp(Gc + dn, 0, 255)
        data[p + 2] = clamp(B + dn, 0, 255)
        data[p + 3] = 255
      }
    }
    buf.ctx.putImageData(buf.img, 0, 0)
  }

  private cloudAt(x: number, y: number): number {
    const a = this.active
    if (!a) return 0
    const i = clamp(Math.floor(x / a.down), 0, a.bw - 1)
    const j = clamp(Math.floor(y / a.down), 0, a.bh - 1)
    return a.cloud[j * a.bw + i] ?? 0
  }

  private fovDeg(b: Basis) {
    return (2 * Math.atan(this.h / 2 / b.F)) / DEG
  }

  // Pass 2 ── deep-sky objects
  private drawDeepSky(s: SkyScene, b: Basis) {
    const ctx = this.ctx
    const pxPerDeg = b.F * DEG
    const fov = this.fovDeg(b)
    const lim = limitingMagnitude(s.variables) - smooth(-18, -8, s.sun.alt) * 4 + clamp(Math.log2(70 / Math.max(2, fov)), 0, 5) * 0.8
    ctx.globalCompositeOperation = 'lighter'
    const dark = 1 - smooth(-10, -3, s.sun.alt)
    // Fainter catalogue objects have no texture of their own: they appear once zoomed in on.
    const known = new Set(s.targets.map((t) => t.id))
    const near = fov > 12 ? [] : this.cat.filter(({ o, hor }) => hor[2] > 0 && !known.has(o.id) && (o.size[0] / 120) * pxPerDeg >= PHOTO_FROM)
    const objects: SceneTarget[] = [
      ...s.targets,
      ...near.map(({ o, hor }) => ({ id: o.id, name: o.name, ...horToAltAz(hor), type: o.type, sizeArcmin: o.size, mag: o.mag, rank: 99, ra: o.ra, dec: o.dec, pa: o.pa })),
    ]
    // Largest first: a cluster inside a photographed nebula is already in that photo.
    objects.sort((x, y) => y.sizeArcmin[0] - x.sizeArcmin[0])
    const covered: [number, number, number][] = []
    for (const tg of objects) {
      if (tg.alt < 0 || tg.type === 'planet' || tg.type === 'moon') continue
      const selected = tg.id === s.selectedId
      const real = (tg.sizeArcmin[0] / 120) * pxPerDeg
      const rx = Math.max(selected ? 5 : 0, real)
      const ry = Math.max(selected ? 3 : 0, (sizeOf(tg.sizeArcmin, tg.pa)[1] / 120) * pxPerDeg)
      if (rx < 1.5 && tg.type !== 'double-star') continue
      const p = this.project(altAzToHor(tg.alt, tg.az), b)
      if (!p || p[0] < -rx * 2 || p[0] > this.w + rx * 2 || p[1] < -rx * 2 || p[1] > this.h + rx * 2) continue
      const occl = 1 - this.cloudAt(p[0], p[1]) * 0.95
      // Extended objects lose more to sky brightness than their integrated magnitude suggests.
      const surfacePenalty = Math.log10(Math.max(1, tg.sizeArcmin[0] * tg.sizeArcmin[1])) * 0.85
      const byEye = clamp((lim + 1.5 - tg.mag - surfacePenalty) / 4, 0, 1) * occl
      // Zooming in is asking to see it: never leave an empty ring, whatever the sky is like.
      const vis = Math.max(byEye, selected ? 0.9 * Math.max(0.35, dark) : smooth(5, PHOTO_FROM, rx) * 0.75 * occl * dark)
      if (vis <= 0.02) continue
      if (tg.type === 'double-star') {
        // The pair itself is among the drawn stars; this keeps the chosen one in sight in any sky.
        if (selected) this.point(p[0], p[1], 2, binOf(0.4), vis)
        continue
      }
      const inside = covered.some(([x, y, r]) => Math.hypot(p[0] - x, p[1] - y) < r)
      if (inside && !selected) continue
      const rnd = mulberry32(seedOf(tg.id))
      const north = tg.ra != null && tg.dec != null ? this.northAngle({ ra: tg.ra, dec: tg.dec }, s, b) : -Math.PI / 2
      const rot = tg.pa != null || tg.sizeArcmin[0] !== tg.sizeArcmin[1] ? longAxis(north, tg.pa) : (rnd() - 0.5) * Math.PI

      const photo = real >= PHOTO_FROM && tg.ra != null && tg.dec != null ? this.objectPhotos.get(tg.id, tg.ra, tg.dec, tg.sizeArcmin[0] / 60, tg.type, tg.mag) : null
      if (photo) {
        const half = (cutoutField(tg.sizeArcmin[0] / 60) / 2) * pxPerDeg
        ctx.save()
        // The chosen object's own, sharper picture shows through the wide one it is part of, without adding up to a glare.
        if (inside) ctx.globalCompositeOperation = 'lighten'
        ctx.globalAlpha = Math.min(1, vis)
        ctx.translate(p[0], p[1])
        ctx.rotate(north + Math.PI / 2)
        ctx.drawImage(photo, -half, -half, half * 2, half * 2)
        ctx.restore()
        covered.push([p[0], p[1], real * 1.1])
        continue
      }
      if (inside) continue
      if (tg.type === 'dark-nebula') {
        // Dust shows as a patch with no stars, not as a glow.
        ctx.save()
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = vis * 0.6
        ctx.translate(p[0], p[1])
        ctx.rotate(rot)
        ctx.scale(rx, ry)
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
        g.addColorStop(0, 'rgba(0,0,0,1)')
        g.addColorStop(0.6, 'rgba(0,0,0,0.7)')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = g
        ctx.fillRect(-1, -1, 2, 2)
        ctx.restore()
        continue
      }
      if (tg.type === 'open-cluster' || tg.type === 'star-cloud') {
        // Resolved member stars as real point sources.
        const n = tg.type === 'star-cloud' ? 260 : 70
        for (let i = 0; i < n; i++) {
          const r = Math.sqrt(rnd()) * (0.4 + 0.6 * rnd())
          const a = rnd() * Math.PI * 2
          const m = Math.pow(rnd(), 3)
          this.point(p[0] + Math.cos(a) * r * rx, p[1] + Math.sin(a) * r * ry, 0.5 + m * 1.3, binOf(m > 0.7 ? -0.1 : rnd() * 1.4), vis * (0.35 + 0.65 * m))
        }
        continue
      }
      const sprite = this.dsoSprite(tg.id, tg.type, ry / Math.max(rx, 0.01))
      const scale = tg.type === 'galaxy' ? 1.25 : 1.35
      ctx.save()
      ctx.globalAlpha = Math.min(1, vis * (tg.type === 'galaxy' ? 1.05 : 0.95))
      ctx.translate(p[0], p[1])
      ctx.rotate(rot)
      ctx.drawImage(sprite, -rx * scale, -ry * scale, rx * 2 * scale, ry * 2 * scale)
      ctx.restore()
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  /** Cached procedural texture for one deep-sky object (computed once per object). */
  private dsoSprite(id: string, type: TargetType, aspect: number): HTMLCanvasElement {
    const cached = this.dsoSprites.get(id)
    if (cached) return cached
    const S = 192
    const { c, ctx } = makeCanvas(S, S)
    const img = ctx.createImageData(S, S)
    const d = img.data
    const rnd = mulberry32(seedOf(id) ^ 0x9e3779b9)
    const ox = rnd() * 50
    const oy = rnd() * 50
    // Visual colour impressions (deliberately muted: the eye sees little colour in faint light).
    const emission: RGB = [222, 138, 162]
    const oiii: RGB = [120, 220, 210]
    const reflect: RGB = [150, 178, 250]
    const snr: RGB = [205, 150, 235]
    const edgeOn = aspect < 0.42
    const arms = 2 + Math.floor(rnd() * 2)
    for (let j = 0; j < S; j++) {
      for (let i = 0; i < S; i++) {
        // Sprite spans ±1.35 object radii (±1.25 for galaxies) so soft edges are not cut.
        const span = type === 'galaxy' ? 1.25 : 1.35
        const x = ((i + 0.5) / S - 0.5) * 2 * span
        const y = ((j + 0.5) / S - 0.5) * 2 * span
        const r = Math.hypot(x, y)
        let R = 0, Gc = 0, B = 0, A = 0
        if (type === 'galaxy') {
          const bulge = Math.exp(-r / 0.07) * 1.1
          const disk = Math.exp(-r / 0.3)
          const th = Math.atan2(y, x)
          const spiral = edgeOn ? 1 : 0.78 + 0.32 * Math.max(0, Math.cos(arms * th - Math.log(r + 0.05) * 5.5)) * smooth(0.08, 0.3, r)
          const knots = 0.85 + 0.3 * fbm(x * 9 + ox, y * 9 + oy, 3)
          let I = bulge + disk * spiral * knots * 0.75
          if (edgeOn) I *= 1 - 0.7 * Math.exp(-((y + 0.02) * (y + 0.02)) / 0.0035) * smooth(0.06, 0.25, Math.abs(x))
          I *= 1 - smooth(0.95, 1.25, r)
          const core = Math.min(1, bulge)
          R = 255 * (0.82 + 0.18 * core)
          Gc = 255 * (0.84 + 0.12 * core)
          B = 255 * (0.95 - 0.12 * core)
          A = clamp(I * 0.9, 0, 1)
        } else if (type === 'planetary') {
          const ring = Math.exp(-((r - 0.5) * (r - 0.5)) / 0.03) + 0.35 * Math.exp(-(r * r) / 0.12)
          const tex = 0.8 + 0.3 * fbm(x * 6 + ox, y * 6 + oy, 3)
          R = oiii[0]
          Gc = oiii[1]
          B = oiii[2]
          A = clamp(ring * tex * (1 - smooth(0.75, 1.0, r)), 0, 1)
        } else if (type === 'globular') {
          // King-like profile with a granular, partly resolved halo.
          const I = 1 / (1 + (r / 0.09) * (r / 0.09)) - 0.07
          const grain = 0.65 + 0.7 * valueNoise(i * 0.9 + ox, j * 0.9 + oy)
          R = 255
          Gc = 240
          B = 214
          A = clamp(I * grain * (1 - smooth(0.7, 1.05, r)), 0, 1)
        } else {
          // Emission / reflection / SNR / dark-edged nebulae: ridged filaments over soft glow.
          const warp = fbm(x * 1.6 + ox, y * 1.6 + oy, 3) - 0.5
          const rr = Math.hypot(x + warp * 0.6, y - warp * 0.4)
          const glow = Math.exp(-(rr * rr) * 2.3)
          const n = fbm(x * 3.2 + ox, y * 3.2 + oy, 5)
          const ridge = Math.pow(1 - Math.abs(2 * fbm(x * 4.5 + oy, y * 4.5 + ox, 4) - 1), 4)
          const dust = smooth(0.52, 0.72, fbm(x * 2.6 + 9 + ox, y * 2.6 - 4, 4))
          let I = glow * (0.35 + 0.75 * n) + ridge * Math.exp(-(rr * rr) * 1.4) * 0.55
          if (type === 'snr') I = ridge * Math.exp(-((r - 0.75) * (r - 0.75)) / 0.08) * 1.3 + glow * 0.12
          I *= 1 - dust * 0.75
          I *= 1 - smooth(1.0, 1.35, r)
          const c = type === 'reflection' ? reflect : type === 'snr' ? snr : emission
          // Bright cores of emission nebulae read greener/teal (O III) to the eye.
          const teal = type === 'emission' ? Math.exp(-(r * r) / 0.05) * 0.6 : 0
          R = c[0] * (1 - teal) + oiii[0] * teal
          Gc = c[1] * (1 - teal) + oiii[1] * teal
          B = c[2] * (1 - teal) + oiii[2] * teal
          A = clamp(I * 0.85, 0, 1)
        }
        const k = (j * S + i) * 4
        d[k] = R
        d[k + 1] = Gc
        d[k + 2] = B
        d[k + 3] = A * 255
      }
    }
    ctx.putImageData(img, 0, 0)
    if (type === 'globular' || type === 'galaxy') {
      // A sprinkle of resolved stars / foreground field stars.
      const n = type === 'globular' ? 160 : 10
      for (let q = 0; q < n; q++) {
        const r = type === 'globular' ? Math.pow(rnd(), 1.6) * 0.8 : rnd() * 1.1
        const a = rnd() * Math.PI * 2
        const x = S / 2 + ((Math.cos(a) * r) / 2.7) * S
        const y = S / 2 + ((Math.sin(a) * r) / 2.7) * S
        ctx.fillStyle = `rgba(255,${235 + rnd() * 20},${200 + rnd() * 55},${0.35 + rnd() * 0.5})`
        ctx.beginPath()
        ctx.arc(x, y, 0.6 + rnd() * 0.8, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    this.dsoSprites.set(id, c)
    return c
  }

  /** A single point source with a magnitude-scaled PSF (crisp core, soft glare halo). */
  private point(x: number, y: number, rc: number, bin: number, a: number) {
    const ctx = this.ctx
    if (rc < 1.15) {
      ctx.globalAlpha = a
      ctx.fillStyle = rgba(BIN_RGB[bin], 1)
      ctx.beginPath()
      ctx.arc(x, y, Math.max(0.45, rc), 0, Math.PI * 2)
      ctx.fill()
      return
    }
    const S = rc * 20
    ctx.globalAlpha = a
    ctx.drawImage(this.starSprites[bin], x - S / 2, y - S / 2, S, S)
    ctx.fillStyle = rgba(BIN_RGB[bin], 1)
    ctx.globalAlpha = a * 0.9
    ctx.beginPath()
    ctx.arc(x, y, rc * 0.72, 0, Math.PI * 2)
    ctx.fill()
  }

  // Pass 3 ── stars
  private drawStars(s: SkyScene, b: Basis, t: number, motion: boolean) {
    const ctx = this.ctx
    const v = s.variables
    const lim = limitingMagnitude(v) - smooth(-18, -8, s.sun.alt) * 4
    const k = 0.18 + ((10 - v.transparencyLevel) / 9) * 0.3 + ((v.humidityHazeLevel - 1) / 9) * 0.2
    const turb = (10 - v.seeingLevel) / 9
    // Zooming in acts like optical aid: fainter catalogue stars appear and points tighten.
    const fov = this.fovDeg(b)
    const zoomGain = clamp(Math.log2(70 / Math.max(2, fov)), 0, 5) * 0.55
    const limit = lim + zoomGain
    const sizeK = 1 + clamp(Math.log2(60 / Math.max(2, fov)), 0, 4) * 0.12
    const labels: [string, number, number, number][] = []
    ctx.globalCompositeOperation = 'lighter'
    for (const st of this.stars) {
      const d = st.hor
      if (d[2] < -0.02) continue
      const pr = this.project(d, b)
      if (!pr) continue
      const [x, y] = pr
      if (x < -30 || y < -30 || x > this.w + 30 || y > this.h + 30) continue
      const alt = Math.asin(d[2]) / DEG
      let az = Math.atan2(-d[1], d[0]) / DEG
      if (az < 0) az += 360
      if (alt < this.groundAt(az)) continue
      const airmass = 1 / Math.max(0.06, Math.sin((alt + 244 / (165 + 47 * Math.pow(Math.max(alt, 0.1), 1.1))) * DEG))
      const mEff = st.mag + k * (airmass - 1)
      const over = limit - mEff
      if (over <= 0) continue
      // Pickable whenever it is above the horizon and bright enough for these skies, even behind
      // cloud, so you can still look a star up on an overcast night.
      if (st.hip && over > 0.35) this.hits.push({ id: `star:${st.hip}`, x, y, r: (0.5 + Math.max(0, 4.6 - mEff) * 0.36) * sizeK * 1.4 + 5, p: 1 })
      const occl = 1 - this.cloudAt(x, y) * 0.97
      if (occl <= 0.03) continue
      let a = Math.pow(clamp(over / 2, 0, 1), 0.8) * occl
      if (motion && turb > 0.05) {
        const amp = turb * (0.15 + 0.45 * Math.exp(-alt / 25))
        a *= 1 - amp * (0.5 + 0.5 * Math.sin(t * (7 + (st.phase % 3) * 3) + st.phase))
      }
      const rc = (0.5 + Math.max(0, 4.6 - mEff) * 0.36) * (1 + turb * 0.35) * sizeK
      this.point(x, y, rc, st.bin, a)
      if (st.name && s.showFigures && a > 0.2 && mEff < (fov > 55 ? 2.05 : fov > 25 ? 2.6 : 4)) labels.push([st.name, x + rc * 1.1 + 5, y, Math.min(1, a)])
    }
    if (fov < FAINT_FROM) this.drawFaintStars(s, b, fov, limit, sizeK)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    for (const [name, x, y, a] of labels) if (name !== s.highlight?.name) this.label(name, x, y, 0.62 * a, 'left', false, [226, 214, 190], 10.5)
  }

  /** Tycho-2 stars to magnitude 11, a little deeper with every step in: what a telescope adds. */
  private drawFaintStars(s: SkyScene, b: Basis, fov: number, limit: number, sizeK: number) {
    // Where the view points, on the sky (the inverse of a rotation is its transpose).
    const r = s.eqjToHor.rot
    const v = [0, 1, 2].map((j) => r[j][0] * b.f[0] + r[j][1] * b.f[1] + r[j][2] * b.f[2])
    const span = (fov * Math.hypot(this.w, this.h)) / this.h
    const ids = patchesFor({ ra: Math.atan2(v[1], v[0]) / DEG, dec: Math.asin(clamp(v[2], -1, 1)) / DEG, span }, 100, 100)
    // Same skies as the bright stars, plus the reach that zooming in adds.
    const deep = Math.min(11, limit + smooth(FAINT_FROM, 2, fov) * 4)
    for (const patch of faintStars(ids, () => this.onPhoto?.()))
      for (const st of patch) {
        if (st.mag > deep) break
        const d = rotate(s.eqjToHor, st.v as Vec3)
        if (d[2] < 0.01) continue
        const p = this.project(d, b)
        if (!p || p[0] < 0 || p[1] < 0 || p[0] > this.w || p[1] > this.h) continue
        const occl = 1 - this.cloudAt(p[0], p[1]) * 0.97
        if (occl <= 0.05) continue
        const over = deep - st.mag
        this.point(p[0], p[1], (0.45 + over * 0.13) * sizeK, binOf(st.bv), clamp(0.35 + over / 3, 0, 1) * occl)
      }
  }

  // Constellation figures (88 IAU, d3-celestial) and their names.
  private drawFigures(s: SkyScene, b: Basis) {
    const ctx = this.ctx
    const fade = clamp(1 - (s.variables.cloudinessLevel - 1) / 12, 0.3, 1)
    const fov = this.fovDeg(b)
    ctx.strokeStyle = `rgba(118,156,232,${0.3 * fade})`
    ctx.lineWidth = 1
    ctx.lineCap = 'round'
    ctx.beginPath()
    const off = (p: [number, number]) => p[0] < -this.w || p[0] > this.w * 2 || p[1] < -this.h || p[1] > this.h * 2
    for (const g of this.segs) {
      if (g.ha[2] < 0.005 || g.hb[2] < 0.005) continue
      const pa = this.project(g.ha, b)
      const pc = this.project(g.hb, b)
      if (!pa || !pc || off(pa) || off(pc)) continue
      const dx = pc[0] - pa[0]
      const dy = pc[1] - pa[1]
      const len = Math.hypot(dx, dy)
      if (len < 12) continue
      // Gap at each end so lines don't run into the stars.
      const gap = Math.min(6, len * 0.2) / len
      ctx.moveTo(pa[0] + dx * gap, pa[1] + dy * gap)
      ctx.lineTo(pc[0] - dx * gap, pc[1] - dy * gap)
      this.segHits.push({ id: `con:${g.con}`, x1: pa[0], y1: pa[1], x2: pc[0], y2: pc[1] })
    }
    ctx.stroke()
    const maxRank = fov > 70 ? 2 : 3
    for (const l of this.conLabels) {
      if (l.rank > maxRank || l.hor[2] < 0.05) continue
      const p = this.project(l.hor, b)
      if (!p || p[0] < 20 || p[0] > this.w - 20 || p[1] < 14 || p[1] > this.h - 14) continue
      this.label(l.name.toUpperCase(), p[0], p[1], (l.rank === 1 ? 0.62 : 0.48) * fade, 'center', false, [150, 178, 236], 10, 2.2)
      this.hits.push({ id: `con:${l.id}`, x: p[0], y: p[1], r: Math.max(16, l.name.length * 4.2), p: 0 })
    }
  }

  // The constellation, pattern or star the user picked: brighter figure and a ring on the star.
  private drawHighlight(h: NonNullable<SkyScene['highlight']>, s: SkyScene, b: Basis) {
    const ctx = this.ctx
    const toScreen = (ra: number, dec: number) => {
      const d = rotate(s.eqjToHor, eqjVector(ra, dec))
      return d[2] < -0.05 ? null : this.project(d, b)
    }
    ctx.save()
    ctx.strokeStyle = 'rgba(140,178,255,0.85)'
    ctx.lineWidth = 1.8
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.shadowColor = 'rgba(79,134,247,0.9)'
    ctx.shadowBlur = 8
    ctx.beginPath()
    for (const line of h.lines) {
      let prev: [number, number] | null = null
      for (const [ra, dec] of line) {
        const p = toScreen(ra, dec)
        if (p && prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < this.w * 1.5) {
          ctx.moveTo(prev[0], prev[1])
          ctx.lineTo(p[0], p[1])
        }
        prev = p
      }
    }
    ctx.stroke()
    if (h.point) {
      const p = toScreen(h.point[0], h.point[1])
      if (p) {
        ctx.shadowBlur = 6
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(p[0], p[1], 11, 0, Math.PI * 2)
        ctx.stroke()
        ctx.shadowBlur = 0
        if (h.name) this.label(h.name, p[0], p[1] - 20, 1, 'center', true)
      }
    }
    ctx.restore()
  }

  // Pass 4 ── Moon and planets
  private drawSolar(s: SkyScene, b: Basis) {
    const ctx = this.ctx
    if (s.moon.alt > this.groundAt(s.moon.az) - 0.3) {
      const p = this.project(altAzToHor(s.moon.alt, s.moon.az), b)
      if (p) {
        // True size once it is more than a few pixels across.
        const rad = Math.max(4.5, b.F * Math.tan((s.moon.view.diameterArcsec / 7200) * DEG))
        const occl = 1 - this.cloudAt(p[0], p[1]) * 0.75
        const k = s.moon.view.phaseFraction
        ctx.save()
        ctx.translate(p[0], p[1])
        // Glare halo (scales with phase).
        ctx.globalCompositeOperation = 'lighter'
        const halo = ctx.createRadialGradient(0, 0, rad * 0.9, 0, 0, rad * 6)
        halo.addColorStop(0, `rgba(200,214,240,${0.22 * k * occl})`)
        halo.addColorStop(1, 'rgba(200,214,240,0)')
        ctx.fillStyle = halo
        ctx.fillRect(-rad * 6, -rad * 6, rad * 12, rad * 12)
        ctx.globalCompositeOperation = 'source-over'
        ctx.restore()
        this.drawBody(s.moon.view, p[0], p[1], rad, this.northAngle(s.moon.view, s, b), [214, 212, 204], occl)
        this.hits.push({ id: 'moon', x: p[0], y: p[1], r: rad + 4 })
        this.label('Moon', p[0], p[1] + rad + 14, 0.85)
      }
    }
    const pxPerArcsec = (b.F * DEG) / 3600
    const fov = this.fovDeg(b)
    const plLimit = limitingMagnitude(s.variables) - smooth(-18, -8, s.sun.alt) * 4 + clamp(Math.log2(70 / Math.max(2, fov)), 0, 5) * 0.55
    for (const pl of s.planets) {
      if (pl.alt < this.groundAt(pl.az)) continue
      const p = this.project(altAzToHor(pl.alt, pl.az), b)
      if (!p || p[0] < -40 || p[0] > this.w + 40 || p[1] < -40 || p[1] > this.h + 40) continue
      const occl = 1 - this.cloudAt(p[0], p[1]) * 0.95
      if (occl < 0.05) continue
      const color = PLANET_COLOR[pl.name] ?? ([255, 248, 230] as RGB)
      const diskR = (pl.view.diameterArcsec / 2) * pxPerArcsec
      // A chosen planet is always shown, as a telescope would, even when the eye alone could not see it.
      const seen = Math.max(clamp((plLimit - pl.view.mag) / 1.5, 0, 1), pl.id === s.selectedId ? 0.9 : 0)
      if (seen <= 0.02) {
        // Too faint to see from here (e.g. Neptune by eye): mark where it is, draw nothing.
        this.hits.push({ id: pl.id, x: p[0], y: p[1], r: 12 })
        this.label(pl.name, p[0] + 9, p[1] - 8, 0.4, 'left', false, [150, 165, 200])
        continue
      }
      ctx.globalCompositeOperation = 'lighter'
      const rc = clamp(1.4 + (1.5 - pl.view.mag) * 0.38, 0.8, 3.6)
      if (diskR < 3) {
        // Unresolved: a steady (non-twinkling) point, brighter than nearby stars.
        const S = rc * 18
        const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], S / 2)
        const pa = occl * seen
        g.addColorStop(0, `rgba(255,255,255,${pa})`)
        g.addColorStop(0.08, rgba(color, pa))
        g.addColorStop(0.2, rgba(color, 0.25 * pa))
        g.addColorStop(1, rgba(color, 0))
        ctx.fillStyle = g
        ctx.fillRect(p[0] - S / 2, p[1] - S / 2, S, S)
      } else {
        ctx.globalCompositeOperation = 'source-over'
        this.drawBody(pl.view, p[0], p[1], diskR, this.northAngle(pl.view, s, b), color, occl)
      }
      ctx.globalCompositeOperation = 'source-over'
      this.hits.push({ id: pl.id, x: p[0], y: p[1], r: Math.max(12, diskR * 1.2) })
      this.label(pl.name, p[0] + Math.max(9, diskR * 1.3 + 6), p[1] - Math.max(8, diskR * 0.6), 0.82, 'left')
    }
  }

  // Pass 4a ── the Sun, comets, asteroids and satellites
  private drawVisitors(s: SkyScene, list: readonly Visitor[], b: Basis) {
    const ctx = this.ctx
    const fov = this.fovDeg(b)
    const night = s.sun.alt < -4
    const taken: [number, number][] = []
    /** a name only where it doesn't run into another one */
    const name = (text: string, x: number, y: number, alpha: number, color: RGB) => {
      if (taken.some(([tx, ty]) => Math.abs(tx - x) < 90 && Math.abs(ty - y) < 14)) return
      taken.push([x, y])
      this.label(text, x, y, alpha, 'left', false, color)
    }
    for (const v of list) {
      if (v.alt < this.groundAt(v.az) - (v.kind === 'sun' ? 0.3 : 0) || (v.kind !== 'sun' && !night)) continue
      const p = this.project(altAzToHor(v.alt, v.az), b)
      if (!p || p[0] < -60 || p[0] > this.w + 60 || p[1] < -60 || p[1] > this.h + 60) continue
      const occl = 1 - this.cloudAt(p[0], p[1]) * 0.8
      if (v.kind === 'sun') {
        const r = Math.max(6, b.F * Math.tan(((v.diameterArcsec ?? 1919) / 7200) * DEG))
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        const g = ctx.createRadialGradient(p[0], p[1], r * 0.8, p[0], p[1], r * 5)
        g.addColorStop(0, `rgba(255,226,160,${0.7 * occl})`)
        g.addColorStop(1, 'rgba(255,190,90,0)')
        ctx.fillStyle = g
        ctx.fillRect(p[0] - r * 5, p[1] - r * 5, r * 10, r * 10)
        ctx.restore()
        ctx.fillStyle = `rgba(255,244,214,${occl})`
        ctx.beginPath()
        ctx.arc(p[0], p[1], r, 0, 2 * Math.PI)
        ctx.fill()
        this.hits.push({ id: v.id, x: p[0], y: p[1], r: r + 4 })
        this.label(v.name, p[0], p[1] + r + 14, 0.85)
        continue
      }
      if (v.kind === 'satellite') {
        // A thin line towards where it will be in a minute, and a dot where it is now.
        ctx.strokeStyle = `rgba(214,228,255,${0.5 * occl})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(p[0], p[1])
        for (const q of (v.path ?? []).slice(1)) {
          const n = this.project(altAzToHor(q.alt, q.az), b)
          if (!n) break
          ctx.lineTo(n[0], n[1])
        }
        ctx.stroke()
        ctx.fillStyle = `rgba(236,243,255,${0.95 * occl})`
        ctx.beginPath()
        ctx.arc(p[0], p[1], 1.7, 0, 2 * Math.PI)
        ctx.fill()
        this.hits.push({ id: v.id, x: p[0], y: p[1], r: 8, p: 1 })
        if (fov < 100) name(v.name, p[0] + 7, p[1] - 7, 0.6, [178, 196, 232])
        continue
      }
      const marked = v.id === s.marked
      // Dozens of faint asteroids would bury the wide view: they join in as it zooms.
      if (v.kind === 'asteroid' && !marked && (v.mag ?? 20) > 8 + Math.max(0, Math.log2(70 / Math.max(2, fov))) * 1.5) continue
      const strong = (v.mag ?? 20) < 9 || marked
      if (v.kind === 'comet') {
        // A soft head with its tail blown away from the Sun, in a size that says "here", not a true picture.
        const sun = this.project(altAzToHor(s.sun.alt, s.sun.az), b)
        const away = sun ? Math.atan2(p[1] - sun[1], p[0] - sun[0]) : -Math.PI / 2
        const L = 22
        ctx.save()
        ctx.translate(p[0], p[1])
        ctx.rotate(away)
        ctx.globalCompositeOperation = 'lighter'
        const tail = ctx.createLinearGradient(0, 0, L, 0)
        tail.addColorStop(0, `rgba(150,232,214,${0.6 * occl})`)
        tail.addColorStop(1, 'rgba(150,232,214,0)')
        ctx.fillStyle = tail
        ctx.beginPath()
        ctx.moveTo(0, -1.8)
        ctx.lineTo(L, -6)
        ctx.lineTo(L, 6)
        ctx.lineTo(0, 1.8)
        ctx.fill()
        ctx.fillStyle = `rgba(214,255,244,${0.95 * occl})`
        ctx.beginPath()
        ctx.arc(0, 0, 2.4, 0, 2 * Math.PI)
        ctx.fill()
        ctx.restore()
      } else {
        // A small diamond: asteroids look like stars, so the shape tells them apart.
        ctx.strokeStyle = `rgba(240,214,160,${0.85 * occl})`
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(p[0], p[1] - 4)
        ctx.lineTo(p[0] + 4, p[1])
        ctx.lineTo(p[0], p[1] + 4)
        ctx.lineTo(p[0] - 4, p[1])
        ctx.closePath()
        ctx.stroke()
      }
      if (marked) {
        ctx.strokeStyle = 'rgba(122,165,255,0.95)'
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctx.arc(p[0], p[1], 14, 0, 2 * Math.PI)
        ctx.stroke()
      }
      this.hits.push({ id: v.id, x: p[0], y: p[1], r: 9, p: strong ? 2 : 1 })
      if (strong || fov < 45) name(v.name, p[0] + (marked ? 18 : 10), p[1] + (marked ? 12 : 11), strong ? 0.85 : 0.6, v.kind === 'comet' ? [160, 226, 212] : [226, 206, 166])
    }
  }

  /** Canvas angle (radians, clockwise from +x) pointing to celestial north at a position (RA hours, Dec degrees). */
  private northAngle(v: { ra: number; dec: number }, s: SkyScene, b: Basis): number {
    const at = (dec: number) => this.project(rotate(s.eqjToHor, eqjVector(v.ra, dec)), b)
    // The body itself is drawn with refraction, so compare two unrefracted points instead.
    const from = at(v.dec - 0.1)
    const to = at(v.dec + 0.1)
    return from && to ? Math.atan2(to[1] - from[1], to[0] - from[0]) : -Math.PI / 2
  }

  /** Photo disk of equatorial radius R at (x, y), turned to its real tilt, with phase and rings. */
  private drawBody(v: SolarView, x: number, y: number, R: number, north: number, color: RGB, alpha: number) {
    const ctx = this.ctx
    const photo = BODY_PHOTO[v.body]
    ctx.save()
    ctx.translate(x, y)
    // East is counterclockwise from north on the sky: turn the body's own north pole to point up.
    ctx.rotate(north + Math.PI / 2 - v.northPa * DEG)
    ctx.globalAlpha = alpha
    const ringR = R * SATURN_RING_RATIO
    const open = v.ringTilt == null ? 0 : Math.max(0.012, Math.abs(Math.sin(v.ringTilt * DEG)))
    const ring = (near: boolean) => {
      const img = open ? this.photo(RING_PHOTO, ringR * 2) : null
      if (!img) return
      // The near half passes south of the centre when we see the rings' north face.
      const south = near === (v.ringTilt ?? 0) >= 0
      ctx.save()
      ctx.beginPath()
      ctx.rect(-ringR, south ? 0 : -ringR, ringR * 2, ringR)
      ctx.clip()
      ctx.drawImage(img, -ringR, -ringR * open, ringR * 2, ringR * 2 * open)
      ctx.restore()
    }
    ring(false)
    ctx.save()
    ctx.scale(1, photo.flat)
    ctx.beginPath()
    ctx.arc(0, 0, R, 0, Math.PI * 2)
    ctx.clip()
    const img = this.photo(photo.src, R * 2)
    if (img) ctx.drawImage(img, -R, -R, R * 2, R * 2)
    else {
      ctx.fillStyle = rgba(color, 1)
      ctx.fillRect(-R, -R, R * 2, R * 2)
    }
    if (v.phaseFraction < 0.998) {
      // Night side (a trace of earthshine), with the bright limb at its position angle.
      ctx.rotate(-Math.PI / 2 - (v.brightLimbPa - v.northPa) * DEG)
      const tx = 1 - 2 * v.phaseFraction
      ctx.fillStyle = 'rgba(7,9,15,0.94)'
      ctx.beginPath()
      ctx.arc(0, 0, R + 1, -Math.PI / 2, Math.PI / 2, true)
      ctx.ellipse(0, 0, Math.abs(tx) * R, R + 1, 0, Math.PI / 2, -Math.PI / 2, tx > 0)
      ctx.fill()
    }
    ctx.restore()
    ring(true)
    ctx.restore()
  }

  /**
   * A body photo at a size close to `px` CSS pixels (halved in steps, so small disks stay smooth), or
   * null until it has loaded.
   */
  private photo(src: string, px: number): HTMLCanvasElement | null {
    let levels = this.photos.get(src)
    if (!levels) {
      const list: HTMLCanvasElement[] = []
      levels = list
      this.photos.set(src, list)
      const img = new Image()
      img.onload = () => {
        let from: CanvasImageSource = img
        for (let n = img.naturalWidth; n >= 8; n = Math.floor(n / 2)) {
          const { c, ctx } = makeCanvas(n, n)
          ctx.drawImage(from, 0, 0, n, n)
          list.push(c)
          from = c
        }
        this.onPhoto?.()
      }
      img.src = src
    }
    const need = px * this.dpr
    let best: HTMLCanvasElement | null = null
    for (const c of levels) if (!best || c.width >= need) best = c
    return best
  }

  private label(text: string, x: number, y: number, alpha: number, align: CanvasTextAlign = 'center', strong = false, color: RGB = [196, 210, 240], size = 11, spacing = 0) {
    const ctx = this.ctx
    ctx.font = `${strong ? 600 : 500} ${size}px var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif`
    const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
    if ('letterSpacing' in c) c.letterSpacing = `${spacing}px`
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillStyle = `rgba(0,0,0,${0.55 * alpha})`
    ctx.fillText(text, x + 0.5, y + 1)
    ctx.fillStyle = strong ? `rgba(255,255,255,${alpha})` : rgba(color, alpha)
    ctx.fillText(text, x, y)
    if ('letterSpacing' in c) c.letterSpacing = '0px'
  }

  // Pass 4b ── ground: open meadow in the dark. A smooth horizon silhouette (distant tree line) faintly
  // back-lit by skyglow, then foreground grass blades and seed heads anchored in azimuth so they pan
  // with the sky. Vector-drawn at full resolution, so the edge stays crisp at any zoom.
  private drawGround(s: SkyScene, b: Basis, cam: SkyCamera) {
    const ctx = this.ctx
    const v = s.variables
    const lp = (v.lightPollutionLevel - 1) / 9
    const moonG = s.moon.alt > 0 ? ((v.moonGlowLevel - 1) / 9) * s.moon.view.phaseFraction : 0
    const tw = smooth(-18, -4, s.sun.alt)
    const amb = 3 + lp * 10 + moonG * 14 + tw * 16
    const fov = this.fovDeg(b)
    const half = Math.min(180, (fov * (this.w / this.h)) / 2 + 12)
    const step = clamp(fov / 260, 0.04, 0.5)
    if (this.groundSrc) {
      this.drawOwnGround(b, cam, amb)
      return
    }
    // Horizon contour across the visible azimuths.
    const pts: [number, number][] = []
    for (let az = cam.az - half; az <= cam.az + half; az += step) {
      const p = this.project(altAzToHor(this.groundAt(az), az), b)
      if (p) pts.push(p)
    }
    if (pts.length < 2) return
    const maxY = Math.max(...pts.map((p) => p[1]))
    if (Math.min(...pts.map((p) => p[1])) > this.h + 40) return
    const top = Math.max(0, Math.min(...pts.map((p) => p[1])))
    const bottom = this.h + 4
    const g = ctx.createLinearGradient(0, top, 0, Math.max(top + 1, Math.min(bottom, maxY + this.h * 0.35)))
    g.addColorStop(0, `rgb(${(5 + amb * 0.55) | 0},${(8 + amb * 0.7) | 0},${(8 + amb * 0.62) | 0})`)
    g.addColorStop(1, `rgb(${(2 + amb * 0.15) | 0},${(3 + amb * 0.2) | 0},${(4 + amb * 0.2) | 0})`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(-10, bottom)
    ctx.lineTo(-10, pts[0][1])
    for (const p of pts) ctx.lineTo(p[0], p[1])
    ctx.lineTo(this.w + 10, pts[pts.length - 1][1])
    ctx.lineTo(this.w + 10, bottom)
    ctx.closePath()
    ctx.fill()
    // Faint back-light along the tree line from sky glow.
    ctx.strokeStyle = `rgba(${(90 + lp * 120) | 0},${(110 + lp * 60) | 0},${(150 - lp * 30) | 0},${0.1 + lp * 0.12 + tw * 0.15})`
    ctx.lineWidth = 1
    ctx.beginPath()
    pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])))
    ctx.stroke()

    // Foreground grass: one blade per 0.16° of azimuth (deterministic), heights in degrees so
    // it behaves like real nearby grass when you zoom.
    const SP = 0.16
    const i0 = Math.floor((cam.az - half) / SP)
    const i1 = Math.ceil((cam.az + half) / SP)
    if (i1 - i0 > 4000) return
    ctx.fillStyle = `rgb(${(3 + amb * 0.3) | 0},${(5 + amb * 0.42) | 0},${(5 + amb * 0.36) | 0})`
    ctx.beginPath()
    const heads: [number, number, number][] = []
    for (let i = i0; i <= i1; i++) {
      const r1 = hash2(i, 17)
      const r2 = hash2(i, 91)
      const r3 = hash2(i * 7 + 3, 5)
      const az = i * SP + (r1 - 0.5) * SP
      const clump = 0.55 + 0.45 * valueNoise(i * 0.045, 2.3)
      const tall = r3 > 0.985
      const hgt = (0.25 + Math.pow(r2, 1.6) * 1.9 * clump) * (tall ? 2.4 : 1)
      const base = this.groundAt(az) - 0.35
      const lean = (r1 - 0.5) * 0.9 * hgt + Math.sin(i * 0.013) * 0.15
      const pb = this.project(altAzToHor(base - 0.4, az), b)
      const pt = this.project(altAzToHor(base + hgt, az + lean), b)
      if (!pb || !pt) continue
      if (pt[0] < -20 || pt[0] > this.w + 20) continue
      const wpx = Math.max(0.7, Math.abs(pt[1] - pb[1]) * (tall ? 0.025 : 0.05))
      const cx = (pb[0] + pt[0]) / 2 - (pt[0] - pb[0]) * 0.25
      const cy = (pb[1] + pt[1]) / 2
      ctx.moveTo(pb[0] - wpx, pb[1])
      ctx.quadraticCurveTo(cx, cy, pt[0], pt[1])
      ctx.quadraticCurveTo(cx + wpx * 0.6, cy, pb[0] + wpx, pb[1])
      ctx.closePath()
      if (tall) heads.push([pt[0], pt[1], Math.max(1, wpx * 2.2)])
    }
    ctx.fill()
    for (const [x, y, r] of heads) {
      ctx.beginPath()
      ctx.ellipse(x, y + r, r * 0.7, r * 1.8, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  /** The visitor's own horizon: a plain dark shape with a lit edge, at any view height. */
  private drawOwnGround(b: Basis, cam: SkyCamera, amb: number) {
    const ctx = this.ctx
    const fov = this.fovDeg(b)
    const wide = Math.min(180, ((fov * (this.w / this.h)) / 2 + 12) / Math.max(0.12, Math.cos(Math.min(89, Math.abs(cam.alt) + fov / 2) * DEG)))
    const step = clamp(fov / 160, 0.1, 1)
    ctx.fillStyle = `rgb(${(4 + amb * 0.5) | 0},${(6 + amb * 0.62) | 0},${(7 + amb * 0.6) | 0})`
    const edge = new Path2D()
    let last: { top: [number, number]; low: [number, number] } | null = null
    ctx.beginPath()
    const n = Math.ceil((2 * wide) / step)
    for (let i = 0; i <= n; i++) {
      const az = cam.az - wide + i * step
      const top = this.project(altAzToHor(this.groundAt(az), az), b)
      const low = this.project(altAzToHor(-12, az), b)
      const cur = top && low ? { top, low } : null
      if (cur && last) {
        ctx.moveTo(last.top[0], last.top[1])
        ctx.lineTo(cur.top[0], cur.top[1])
        ctx.lineTo(cur.low[0], cur.low[1])
        ctx.lineTo(last.low[0], last.low[1])
        ctx.closePath()
        edge.moveTo(last.top[0], last.top[1])
        edge.lineTo(cur.top[0], cur.top[1])
      }
      last = cur
    }
    ctx.fill()
    ctx.strokeStyle = `rgba(${(120 + amb * 2) | 0},${(140 + amb) | 0},170,0.4)`
    ctx.lineWidth = 1
    ctx.stroke(edge)
  }

  /** Adds one line over the sky to the current path, broken where it leaves the view. */
  private trace(points: Iterable<Vec3>, b: Basis) {
    const ctx = this.ctx
    let pen = false
    for (const v of points) {
      const p = v[2] < -0.2 ? null : this.project(v, b)
      if (!p || Math.abs(p[0]) > this.w * 4 || Math.abs(p[1]) > this.h * 4) {
        pen = false
        continue
      }
      if (pen) ctx.lineTo(p[0], p[1])
      else ctx.moveTo(p[0], p[1])
      pen = true
    }
  }

  private drawBorders(s: SkyScene, b: Basis) {
    const ctx = this.ctx
    ctx.strokeStyle = 'rgba(198,160,92,0.42)'
    ctx.lineWidth = 1
    ctx.setLineDash([5, 4])
    ctx.beginPath()
    for (const line of this.borderV) this.trace(line.map((v) => rotate(s.eqjToHor, v)), b)
    ctx.stroke()
    ctx.setLineDash([])
  }

  /** Grid spacing in degrees: the widest step that still gives about three lines across the view. */
  private spacing(b: Basis, steps: readonly number[]) {
    const fov = this.fovDeg(b)
    return steps.find((x) => fov / x >= 3) ?? steps[steps.length - 1]
  }

  /** The part of the view where a grid name stays clear of the buttons and the time slider. */
  private gridName(text: string, v: Vec3, b: Basis, ink: RGB) {
    const p = v[2] < 0.02 ? null : this.project(v, b)
    if (p && p[0] > 26 && p[0] < this.w - 26 && p[1] > 52 && p[1] < this.h - 90) this.label(text, p[0], p[1], 0.75, 'center', false, ink, 10)
  }

  /** Right ascension and declination, J2000. */
  private drawEquatorial(s: SkyScene, b: Basis) {
    const ctx = this.ctx
    const fov = this.fovDeg(b)
    const dDec = this.spacing(b, [30, 20, 10, 5, 2, 1, 0.5])
    const dRa = this.spacing(b, [30, 15, 7.5, 3.75]) / 15
    const at = (ra: number, dec: number) => rotate(s.eqjToHor, eqjVector(ra, dec))
    // Only the patch of sky in view, with room to spare; every hour near a pole.
    const mid = this.skyOf(b.f, s)
    const reach = (fov * Math.max(1, this.w / this.h)) / 2 + 2 * dDec
    const near = Math.min(89, Math.abs(mid.dec) + reach)
    const raHalf = Math.min(12, reach / 15 / Math.max(0.05, Math.cos(near * DEG)))
    const ra0 = Math.floor((mid.ra - raHalf) / dRa) * dRa
    const ra1 = raHalf >= 12 ? ra0 + 24 : mid.ra + raHalf + dRa
    const dec0 = Math.max(-90, Math.floor((mid.dec - reach) / dDec) * dDec)
    const dec1 = Math.min(90, mid.dec + reach)
    const fine = clamp(fov / 40, 0.05, 2)
    ctx.strokeStyle = 'rgba(96,186,190,0.26)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let ra = ra0; ra < ra1 - 1e-6; ra += dRa) {
      const pts: Vec3[] = []
      for (let d = Math.max(-88, dec0); d <= Math.min(88, dec1) + 1e-6; d += fine) pts.push(at(ra, d))
      this.trace(pts, b)
    }
    for (let d = dec0; d <= dec1 + 1e-6; d += dDec) {
      if (Math.abs(d) > 89.9) continue
      const pts: Vec3[] = []
      const step = Math.min(0.25, fine / 15 / Math.max(0.05, Math.cos(d * DEG)))
      for (let ra = ra0; ra <= ra1 + step; ra += step) pts.push(at(ra, d))
      this.trace(pts, b)
    }
    ctx.stroke()
    // Each line is named once, along the middle of the view.
    const ink: RGB = [128, 208, 210]
    const midDec = Math.round(mid.dec / dDec) * dDec
    const midRa = Math.round(mid.ra / dRa) * dRa
    for (let ra = ra0; ra < ra1 - 1e-6; ra += dRa) {
      const min = Math.round((((ra % 24) + 24) % 24) * 60) % 1440
      this.gridName(`${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}`, at(ra, clamp(midDec - dDec / 2, -80, 80)), b, ink)
    }
    for (let d = dec0; d <= dec1 + 1e-6; d += dDec) if (Math.abs(d) < 89.9) this.gridName(`${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(Math.round(d * 10) / 10)}°`, at(midRa + dRa / 2, d), b, ink)
  }

  /** J2000 position of a direction in the horizon frame (the matrix is a rotation, so its transpose undoes it). */
  private skyOf(h: Vec3, s: SkyScene): { ra: number; dec: number } {
    const r = s.eqjToHor.rot
    const [x, y, z] = r.map((c) => c[0] * h[0] + c[1] * h[1] + c[2] * h[2])
    return { ra: (Math.atan2(y, x) / DEG / 15 + 24) % 24, dec: Math.asin(clamp(z, -1, 1)) / DEG }
  }

  /** Height above the horizon and compass direction. */
  private drawAltAz(b: Basis) {
    const ctx = this.ctx
    const dAlt = this.spacing(b, [30, 15, 10, 5, 2, 1])
    const dAz = this.spacing(b, [45, 30, 15, 10, 5, 2, 1])
    const f = horToAltAz(b.f)
    const fov = this.fovDeg(b)
    const reach = (fov * Math.max(1, this.w / this.h)) / 2 + dAlt
    const lo = Math.max(0, Math.floor((f.alt - reach) / dAlt) * dAlt)
    const hi = Math.min(90, f.alt + reach)
    const half = Math.min(180, reach / Math.max(0.05, Math.cos(Math.min(89, Math.abs(f.alt) + fov / 2) * DEG)))
    const az0 = Math.floor((f.az - half) / dAz) * dAz
    const az1 = half >= 180 ? az0 + 360 : f.az + half + dAz
    const fine = clamp(fov / 40, 0.05, 2)
    ctx.strokeStyle = 'rgba(150,176,232,0.24)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let az = az0; az < az1 - 1e-6; az += dAz) {
      const pts: Vec3[] = []
      for (let a = Math.max(lo, this.groundAt(az)); a <= Math.min(88, hi); a += fine) pts.push(altAzToHor(a, az))
      this.trace(pts, b)
    }
    for (let a = lo; a <= hi + 1e-6; a += dAlt) {
      if (a > 89) continue
      const pts: Vec3[] = []
      const step = Math.min(3, fine / Math.max(0.05, Math.cos(a * DEG)))
      for (let az = az0; az <= az1 + step; az += step) pts.push(a >= this.groundAt(az) ? altAzToHor(a, az) : [0, 0, -1])
      this.trace(pts, b)
    }
    ctx.stroke()
    const ink: RGB = [170, 192, 240]
    const name = (text: string, alt: number, az: number) => alt >= this.groundAt(az) && this.gridName(text, altAzToHor(alt, az), b, ink)
    const midAz = Math.round(f.az / dAz) * dAz
    const midAlt = clamp(Math.round(f.alt / dAlt) * dAlt, dAlt, 75)
    for (let a = Math.max(dAlt, lo); a <= hi + 1e-6; a += dAlt) if (a < 89) name(`${a}° up`, a, midAz + dAz / 2)
    for (let az = az0; az < az1 - 1e-6; az += dAz) name(`${((az % 360) + 360) % 360}°`, midAlt + dAlt / 2, az)
  }

  // Pass 5 ── horizon grid & cardinal ring
  private drawGrid(b: Basis, full: boolean) {
    const ctx = this.ctx
    if (full) this.drawAltAz(b)
    ctx.setLineDash([2, 6])
    ctx.strokeStyle = 'rgba(120,150,210,0.14)'
    ctx.lineWidth = 1
    for (const ring of full ? [] : [30, 60]) {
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
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
    for (let i = 0; i < 8; i++) {
      const az = i * 45
      const p = this.project(altAzToHor(this.groundAt(az) + 1.2, az), b)
      if (!p || p[0] < 0 || p[0] > this.w) continue
      const major = i % 2 === 0
      ctx.font = `${major ? 600 : 500} ${major ? 13 : 11}px var(--font-geist-mono), ui-monospace, monospace`
      ctx.textAlign = 'center'
      ctx.fillStyle = major ? 'rgba(239,243,255,0.92)' : 'rgba(150,170,210,0.75)'
      ctx.fillText(names[i], p[0], Math.min(p[1], this.h - 12))
    }
    ctx.strokeStyle = 'rgba(150,170,210,0.35)'
    ctx.beginPath()
    for (let az = 0; az < 360; az += 15) {
      if (az % 45 === 0) continue
      const p = this.project(altAzToHor(this.groundAt(az) + 0.6, az), b)
      if (!p) continue
      ctx.moveTo(p[0], p[1] - 4)
      ctx.lineTo(p[0], p[1] + 2)
    }
    ctx.stroke()
  }

  /**
   * NGC/IC objects beyond the circled targets, revealed by zoom: none in a wide view, then brighter
   * than mag 8, 10, 12, 14 as the field narrows, and everything below 2°. Faint dashed rings,
   * tappable; names once zoomed in.
   */
  private drawCatalog(s: SkyScene, b: Basis) {
    if (!this.cat.length) return
    const pxPerDeg = b.F * DEG
    const fov = this.h / pxPerDeg
    const limit = fov > 45 ? -Infinity : fov > 25 ? 8 : fov > 12 ? 10 : fov > 5 ? 12 : fov > 2 ? 14 : Infinity
    if (limit === -Infinity) return
    const shownIds = new Set(s.targets.map((t) => t.id))
    // Objects inside a circled target (a cluster inside M33) get no name, so labels don't pile up.
    const rings: [number, number, number][] = []
    for (const t of s.targets) {
      if (t.alt < 0) continue
      const q = this.project(altAzToHor(t.alt, t.az), b)
      if (q) rings.push([q[0], q[1], Math.max(9, (t.sizeArcmin[0] / 120) * pxPerDeg * 1.1) + 6])
    }
    const ctx = this.ctx
    let drawn = 0
    ctx.lineWidth = 1
    for (const c of this.cat) {
      const o = c.o
      const mag = o.magKnown === false ? 99 : o.mag
      if (mag > limit || c.hor[2] < 0 || shownIds.has(o.id)) continue
      const p = this.project(c.hor, b)
      if (!p || p[0] < -20 || p[0] > this.w + 20 || p[1] < -20 || p[1] > this.h + 20) continue
      if (++drawn > 500) break
      const rx = Math.max(3.5, (o.size[0] / 120) * pxPerDeg)
      const ry = Math.max(3.5, (sizeOf(o.size, o.pa)[1] / 120) * pxPerDeg)
      const sel = o.id === s.selectedId
      ctx.strokeStyle = sel ? 'rgba(96,150,255,0.95)' : 'rgba(165,192,245,0.5)'
      ctx.setLineDash(sel ? [] : [2, 3])
      ctx.beginPath()
      ctx.ellipse(p[0], p[1], rx, ry, rx > 6 && rx !== ry ? longAxis(this.northAngle(o, s, b), o.pa) : 0, 0, Math.PI * 2)
      ctx.stroke()
      this.hits.push({ id: o.id, x: p[0], y: p[1], r: Math.max(rx, ry) + 3, p: 1 })
      if (sel || (fov <= 10 && !rings.some(([x, y, r]) => Math.hypot(p[0] - x, p[1] - y) < r))) this.label(o.name, p[0], p[1] - ry - 8, sel ? 1 : 0.6, 'center', sel, undefined, 10)
      if (sel && s.frame) this.drawFrame(p[0], p[1], s.frame, pxPerDeg)
    }
    ctx.setLineDash([])
  }

  private drawTargets(s: SkyScene, b: Basis) {
    const ctx = this.ctx
    for (const tg of s.targets) {
      if (tg.alt < 0 || tg.type === 'planet' || tg.type === 'moon') continue
      if (s.layers?.objects === false && tg.id !== s.selectedId) continue
      const p = this.project(altAzToHor(tg.alt, tg.az), b)
      if (!p || p[0] < -40 || p[0] > this.w + 40 || p[1] < -40 || p[1] > this.h + 40) continue
      const selected = tg.id === s.selectedId
      const pxPerDeg = b.F * DEG
      const rx = Math.max(7, (tg.sizeArcmin[0] / 120) * pxPerDeg * 1.1)
      const ry = Math.max(7, (sizeOf(tg.sizeArcmin, tg.pa)[1] / 120) * pxPerDeg * 1.1)
      ctx.strokeStyle = selected ? 'rgba(96,150,255,0.95)' : 'rgba(150,180,240,0.4)'
      ctx.lineWidth = selected ? 1.5 : 1
      ctx.setLineDash(selected ? [] : [3, 4])
      ctx.beginPath()
      const turn = rx !== ry && tg.ra != null && tg.dec != null ? longAxis(this.northAngle({ ra: tg.ra, dec: tg.dec }, s, b), tg.pa) : 0
      ctx.ellipse(p[0], p[1], rx, ry, turn, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
      this.hits.push({ id: tg.id, x: p[0], y: p[1], r: Math.max(rx, ry) + 4 })
      if (selected || tg.rank < 10) this.label(tg.name, p[0], p[1] - Math.hypot(rx * Math.sin(turn), ry * Math.cos(turn)) - 9, selected ? 1 : 0.7, 'center', selected)
      if (selected && s.frame) this.drawFrame(p[0], p[1], s.frame, pxPerDeg)
    }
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
    ctx.strokeStyle = 'rgba(37,99,235,0.95)'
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
      ctx.strokeStyle = 'rgba(37,99,235,0.3)'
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
