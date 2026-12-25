// Comets and asteroids placed for a night. They move, so a saved one keeps its name, never its position:
// the position is worked out again from the orbit for whichever night is being planned.
import type { Observer } from 'astronomy-engine'
import { asteroidLook, cometPhoto } from './small-body-photos'
import { comaText, cometLook, tailText } from './comet-look'
import { eqjToHorMatrix, fixedAltAz, type NightWindow } from './ephemeris'
import { horizonAltitude, type Horizon } from './horizon'
import type { PlanSubject } from './plan-subject'
import { motion, smallBodyAt, type SmallBody, type SmallBodyNow } from './small-bodies'

/** "comet:C/2026 A2 (Bok)", "asteroid:1 Ceres" */
export const bodyId = (b: SmallBody) => `${b.kind}:${b.name}`
export const isBodyId = (id: string) => /^(comet|asteroid):/.test(id)

export interface TonightBody extends SmallBodyNow {
  body: SmallBody
  /** highest while dark and clear of the visitor's own horizon; -90 when it never is */
  maxAlt: number
  bestTime: Date
  az: number
  /** arcsec per minute */
  speed: number
}

/** Where each one is at its best tonight. */
export function bodiesTonight(bodies: readonly SmallBody[], w: NightWindow, obs: Observer, horizon?: Horizon | null): TonightBody[] {
  const mid = new Date((w.darkStart.getTime() + w.darkEnd.getTime()) / 2)
  const times: Date[] = []
  for (let t = w.darkStart.getTime(); t <= w.darkEnd.getTime(); t += 15 * 60000) times.push(new Date(t))
  const mats = times.map((t) => eqjToHorMatrix(t, obs))
  return bodies.map((body) => {
    const m = smallBodyAt(body, mid, obs)
    let k = 0
    let top = { alt: -90, az: 0 }
    mats.forEach((mat, i) => {
      const h = fixedAltAz(m.ra, m.dec, mat)
      if (h.alt > top.alt && (!horizon || h.alt > horizonAltitude(horizon, h.az))) {
        top = h
        k = i
      }
    })
    const bestTime = times[k] ?? mid
    return { ...smallBodyAt(body, bestTime, obs), body, maxAlt: top.alt, az: top.az, bestTime, speed: motion(body, bestTime, obs) }
  })
}

interface Movable {
  id: string
  ra: number | null
  dec: number | null
  mag: number | null
  placedFor?: string
}
/** Saved targets with comets and asteroids where they are on this night; without its orbit one has no position. */
export function placeForNight<T extends Movable>(targets: readonly T[], bodies: readonly SmallBody[] | null | undefined, w: NightWindow, obs: Observer, night: string): T[] {
  return targets.map((t) => {
    if (!isBodyId(t.id)) return t
    const b = bodies?.find((x) => bodyId(x) === t.id)
    if (!b) return { ...t, ra: null, dec: null, placedFor: undefined }
    const p = bodiesTonight([b], w, obs)[0]
    return { ...t, ra: p.ra, dec: p.dec, mag: p.mag, placedFor: night }
  })
}

export function bodySubject(id: string, bodies: readonly SmallBody[] | null | undefined, w: NightWindow, obs: Observer, night: string): PlanSubject | null {
  const b = bodies?.find((x) => bodyId(x) === id)
  if (!b) return null
  const p = bodiesTonight([b], w, obs)[0]
  const look = b.kind === 'comet' ? cometLook(b, p.bestTime, obs) : null
  const rock = look ? null : asteroidLook(b)
  return { id, kind: 'dso', name: b.name, subtitle: `${b.kind === 'comet' ? 'Comet' : 'Asteroid'} · where it is on ${night}; it moves from night to night`, ra: p.ra, dec: p.dec, extent: [0, 0], lines: [], body: null, mag: p.mag, type: null, placedFor: night, drawn: look ? { kind: 'comet', look, photo: cometPhoto(b), earth: p.earth } : { kind: 'asteroid', look: rock, earth: p.earth }, facts: [...(rock ? [['Across', `about ${rock.km.toLocaleString('en-US')} km`] as [string, string]] : []), ['Brightness', `about mag ${p.mag.toFixed(1)}`], ...(look ? [['Glow, estimated', comaText(look)] as [string, string], ['Tail, estimated', tailText(look)] as [string, string]] : [])] }
}
