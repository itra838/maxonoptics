// A way to a target by hand: from a star anyone can see, through stars a finder shows, in steps that
// fit its field. The route is the cheapest path through the catalogue (Dijkstra): few steps, short
// steps, bright stars.
import type { Observer } from 'astronomy-engine'
import { eqjToHorMatrix, eqjVector, horToAltAz, rotate, type Vec3 } from './ephemeris'
import { starFacts } from './sky-index'
import { STARS } from './star-catalog'

const D = Math.PI / 180
/** What a common 6×30 to 9×50 finder shows, with room at the edge. */
export const FINDER_FIELD = 5
const FAINTEST = 6

export interface HopPoint {
  name: string
  hip: number | null
  mag: number | null
  ra: number
  dec: number
  /** offset from the target for the chart, degrees: right and up as seen by eye at that time */
  x: number
  y: number
}
export interface Hop {
  from: HopPoint
  to: HopPoint
  deg: number
  /** which way, as seen by eye: degrees clockwise from straight up */
  angle: number
}
export interface StarHop {
  start: HopPoint & { alt: number; az: number }
  hops: Hop[]
  /** other stars for the chart */
  field: HopPoint[]
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const angle = (a: Vec3, b: Vec3) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) / D

const WAYS = ['up', 'up and right', 'right', 'down and right', 'down', 'down and left', 'left', 'up and left']
/** Clockwise from straight up. */
export const wayText = (deg: number) => WAYS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]

/** How the finder shows the sky. */
export type FinderView = 'eye' | 'inverted' | 'mirror'
/** The same direction as it looks through that finder. */
export const seenAngle = (angle: number, view: FinderView) => (view === 'inverted' ? angle + 180 : view === 'mirror' ? -angle : angle)

/** Tangent-plane offset of `p` from `c`, both unit vectors in the horizontal frame: right and up, degrees. */
function offset(p: Vec3, c: Vec3): [number, number] | null {
  // Horizontal frame: x north, y west, z up. Facing az, right is az + 90.
  const { alt, az } = horToAltAz(c)
  const right: Vec3 = [-Math.sin(az * D), -Math.cos(az * D), 0]
  const up: Vec3 = [-Math.sin(alt * D) * Math.cos(az * D), Math.sin(alt * D) * Math.sin(az * D), Math.cos(alt * D)]
  const z = dot(p, c)
  if (z < 0.2) return null
  return [dot(p, right) / z / D, dot(p, up) / z / D]
}

export function starHop(target: { name: string; ra: number; dec: number }, date: Date, obs: Observer): StarHop | null {
  const m = eqjToHorMatrix(date, obs)
  const goal = rotate(m, eqjVector(target.ra, target.dec))
  if (horToAltAz(goal).alt < 5) return null
  const nodes: { v: Vec3; star: (typeof STARS)[number] | null }[] = [{ v: goal, star: null }]
  for (const s of STARS) {
    if (s.mag > FAINTEST) break
    if (!s.hip) continue
    const v = rotate(m, eqjVector(s.ra, s.dec))
    const sep = angle(v, goal)
    if (sep < 0.02 || sep > 32 || v[2] < 0.08) continue
    nodes.push({ v, star: s })
  }

  // Out from the target; the first naked-eye star that ends the cheapest route is where to begin.
  const route = (step: number, brightest: number): number[] | null => {
    const cos = Math.cos(step * D)
    const cost = nodes.map(() => Infinity)
    const prev = nodes.map(() => -1)
    const done = nodes.map(() => false)
    cost[0] = 0
    let end = -1
    let endCost = Infinity
    for (;;) {
      let u = -1
      for (let i = 0; i < nodes.length; i++) if (!done[i] && cost[i] < Infinity && (u < 0 || cost[i] < cost[u])) u = i
      if (u < 0 || cost[u] >= endCost) break
      done[u] = true
      const s = nodes[u].star
      if (s && s.mag <= brightest) {
        const c = cost[u] + Math.max(0, s.mag) * 0.35
        if (c < endCost) {
          end = u
          endCost = c
        }
      }
      for (let w = 1; w < nodes.length; w++) {
        if (done[w] || dot(nodes[u].v, nodes[w].v) < cos) continue
        const len = angle(nodes[u].v, nodes[w].v)
        const c = cost[u] + 1 + 0.6 * (len / step) ** 2 + 0.3 * Math.max(0, nodes[w].star!.mag - 4)
        if (c < cost[w]) {
          cost[w] = c
          prev[w] = u
        }
      }
    }
    if (end < 0) return null
    const path = [end]
    while (path[path.length - 1] !== 0) path.push(prev[path[path.length - 1]])
    return path
  }
  const path = route(FINDER_FIELD, 2.8) ?? route(FINDER_FIELD, 3.6) ?? route(FINDER_FIELD * 1.8, 3.6)
  if (!path) return null

  const point = (i: number): HopPoint => {
    const { v, star: s } = nodes[i]
    const [x, y] = offset(v, goal) ?? [0, 0]
    return s ? { name: starFacts(s.hip)?.display ?? `HIP ${s.hip}`, hip: s.hip, mag: s.mag, ra: s.ra, dec: s.dec, x, y } : { name: target.name, hip: null, mag: null, ra: target.ra, dec: target.dec, x, y }
  }
  const hops: Hop[] = []
  for (let k = 0; k + 1 < path.length; k++) {
    const a = nodes[path[k]].v
    const [dx, dy] = offset(nodes[path[k + 1]].v, a) ?? [0, 0]
    hops.push({ from: point(path[k]), to: point(path[k + 1]), deg: angle(a, nodes[path[k + 1]].v), angle: Math.atan2(dx, dy) / D })
  }
  const on = new Set(path)
  const field = nodes.flatMap((nd, i) => (nd.star && !on.has(i) && offset(nd.v, goal) ? [point(i)] : []))
  return { start: { ...point(path[0]), ...horToAltAz(nodes[path[0]].v) }, hops, field }
}

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
export const compassText = (az: number) => POINTS[Math.round((((az % 360) + 360) % 360) / 45) % 8]
/** A fist at arm's length covers about 10° of sky. */
export function fistsText(alt: number): string {
  const f = Math.round(alt / 5) / 2
  return f < 1 ? 'less than a fist' : f === 1 ? 'about one fist' : `about ${Number.isInteger(f) ? f : `${Math.floor(f)}½`} fists`
}
