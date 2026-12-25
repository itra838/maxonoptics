// The framing view's camera: where on the sky it points and how far it is zoomed, and the maths that
// turns sky positions into pixels and back. Pure functions, shared by the star chart, the frame and
// planet overlays and (through zoomFactor) the Aladin survey images underneath, so all of them line
// up at every zoom, from the whole globe down to a planet's disk. North is up and east is left.

const D = Math.PI / 180

export type Vec = readonly [number, number, number]

export interface SkyCamera {
  /** centre, degrees (J2000) */
  ra: number
  dec: number
  /** view width ÷ scale at the centre, degrees. Equals the real field of view while that is small. */
  span: number
}

export const vecOf = (raDeg: number, decDeg: number): Vec => {
  const c = Math.cos(decDeg * D)
  return [c * Math.cos(raDeg * D), c * Math.sin(raDeg * D), Math.sin(decDeg * D)]
}
const norm360 = (x: number) => ((x % 360) + 360) % 360
/** Shortest way from a to b, degrees (−180 to 180). */
export const turn = (a: number, b: number) => norm360(b - a + 180) - 180

/**
 * How a camera lens differs from a globe: 1 is a flat (gnomonic) picture, in which a camera frame is
 * a true rectangle; 0 is the sky as a globe seen from outside (orthographic). The star chart moves
 * smoothly from one to the other as it zooms out; survey photos are always the globe.
 */
export function flatness(span: number, globe: boolean): number {
  if (globe) return 0
  const t = Math.min(1, Math.max(0, (span - 60) / 90))
  return 1 - t * t * (3 - 2 * t)
}

export interface Projector {
  w: number
  h: number
  /** pixels per radian at the centre */
  k: number
  m: number
  /** Pixel position, or null when it is on the far side */
  px(v: Vec): [number, number] | null
  at(raDeg: number, decDeg: number): [number, number] | null
  /** RA/Dec (degrees) under a pixel, or null outside the globe */
  sky(x: number, y: number): [number, number] | null
}

export function projector(cam: SkyCamera, w: number, h: number, globe: boolean): Projector {
  const k = w / (cam.span * D)
  const m = flatness(cam.span, globe)
  const sa = Math.sin(cam.ra * D)
  const ca = Math.cos(cam.ra * D)
  const sd = Math.sin(cam.dec * D)
  const cd = Math.cos(cam.dec * D)
  const far = 0.08 * m
  const px = (v: Vec): [number, number] | null => {
    const z = v[0] * cd * ca + v[1] * cd * sa + v[2] * sd
    if (z <= far) return null
    const g = k / (1 - (1 - z) * m)
    const x = -v[0] * sa + v[1] * ca
    const y = -v[0] * sd * ca - v[1] * sd * sa + v[2] * cd
    return [w / 2 - x * g, h / 2 - y * g]
  }
  return {
    w,
    h,
    k,
    m,
    px,
    at: (ra, dec) => px(vecOf(ra, dec)),
    sky: (X, Y) => {
      const ex = (w / 2 - X) / k
      const ny = (h / 2 - Y) / k
      const rho = Math.hypot(ex, ny)
      if (rho < 1e-12) return [norm360(cam.ra), cam.dec]
      // Undo ρ = sin θ / (1 − (1 − cos θ)·m).
      const a = Math.hypot(1, rho * m)
      const s = (rho * (1 - m)) / a
      if (s >= 1) return null
      const th = Math.atan(rho * m) + Math.asin(s)
      const x = (ex / rho) * Math.sin(th)
      const y = (ny / rho) * Math.sin(th)
      const z = Math.cos(th)
      const vx = -x * sa - y * sd * ca + z * cd * ca
      const vy = x * ca - y * sd * sa + z * cd * sa
      const vz = y * cd + z * sd
      return [norm360(Math.atan2(vy, vx) / D), Math.asin(Math.max(-1, Math.min(1, vz))) / D]
    },
  }
}

/** Widest zoom: the whole globe with a little space around it. */
export const maxSpan = (w: number, h: number) => (2 / D) * Math.max(1, w / h) * 1.06

/** Aladin's own zoom number for the same scale (its globe exactly fills the width at 1). */
export const aladinZoom = (span: number) => (span * D) / 2

/** Move the camera so that the sky position `p` sits under pixel (x, y). */
export function holdUnder(cam: SkyCamera, p: readonly [number, number], x: number, y: number, w: number, h: number, globe: boolean): SkyCamera {
  let c = cam
  for (let i = 0; i < 4; i++) {
    const q = projector(c, w, h, globe).sky(x, y)
    if (!q) return cam
    const dRa = Math.max(-40, Math.min(40, turn(q[0], p[0])))
    c = { ...c, ra: norm360(c.ra + dRa), dec: Math.max(-89.9, Math.min(89.9, c.dec + p[1] - q[1])) }
  }
  return c
}

/** Smallest span (degrees) at which every point fits inside the view with `room` of it left free (0.1 = 10%). */
export function fitSpan(ra: number, dec: number, points: readonly (readonly [number, number])[], w: number, h: number, globe: boolean, room = 0.16): number {
  const vs = points.map(([r, d]) => vecOf(r, d))
  const ok = (span: number) => {
    const p = projector({ ra, dec, span }, w, h, globe)
    return vs.every((v) => {
      const q = p.px(v)
      return !!q && Math.abs(q[0] - w / 2) <= (w / 2) * (1 - room) && Math.abs(q[1] - h / 2) <= (h / 2) * (1 - room)
    })
  }
  let hi = maxSpan(w, h)
  if (!ok(hi)) return hi
  let lo = 1e-4
  for (let i = 0; i < 40; i++) {
    const mid = Math.sqrt(lo * hi)
    if (ok(mid)) hi = mid
    else lo = mid
  }
  return hi
}

/** Real angle across the middle of the view, degrees; null once the globe's edge is in sight. */
export function fieldAcross(p: Projector): number | null {
  const l = p.sky(0, p.h / 2)
  const r = p.sky(p.w, p.h / 2)
  if (!l || !r) return null
  const a = vecOf(...l)
  const b = vecOf(...r)
  const c = p.sky(p.w / 2, p.h / 2)!
  const half = (u: Vec, v: Vec) => 2 * Math.asin(Math.min(1, Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) / 2))
  const mid = vecOf(...c)
  return (half(a, mid) + half(mid, b)) / D
}

/** Points along the great circle through a closed outline, close enough to draw as straight lines. */
export function outline(corners: readonly (readonly [number, number])[], stepDeg = 2): [number, number][] {
  const out: [number, number][] = []
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]
    const u = vecOf(a[0], a[1])
    const v = vecOf(b[0], b[1])
    const n = Math.max(1, Math.ceil(Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) / D / stepDeg))
    for (let j = 0; j < n; j++) {
      const t = j / n
      const p = [0, 1, 2].map((c) => u[c] * (1 - t) + v[c] * t)
      out.push(j === 0 ? [a[0], a[1]] : [norm360(Math.atan2(p[1], p[0]) / D), Math.atan2(p[2], Math.hypot(p[0], p[1])) / D])
    }
  })
  return out
}

/** Circle of angular radius r (degrees) around a point. */
export function ring(ra: number, dec: number, r: number, n = 72): [number, number][] {
  const p = projector({ ra, dec, span: 90 }, 90 * D, 90 * D, true) // unit scale: pixels are sines
  const s = Math.sin(Math.min(89.9, r) * D)
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * 2 * Math.PI
    return p.sky(p.w / 2 - s * Math.sin(t), p.h / 2 - s * Math.cos(t))!
  })
}
