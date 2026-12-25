// The Sun, comets, bright asteroids and satellites as the sky map draws them.
import type { Observer } from 'astronomy-engine'
import { bodyAltAz, eqjToHorMatrix, fixedAltAz } from './ephemeris'
import { smallBodyAt, type SmallBody } from './small-bodies'
import { sunDiameterArcsec } from './sun-day'

export interface Visitor {
  /** "sun", "comet:C/2026 A2 (Bok)", "asteroid:4 Vesta", "sat:25544" */
  id: string
  kind: 'sun' | 'comet' | 'asteroid' | 'satellite'
  name: string
  alt: number
  az: number
  mag: number | null
  /** the Sun's width */
  diameterArcsec?: number
  /** a satellite's path over the next minute, alt/az */
  path?: { alt: number; az: number }[]
}

export function sunVisitor(t: Date, obs: Observer): Visitor {
  const p = bodyAltAz('Sun', t, obs)
  return { id: 'sun', kind: 'sun', name: 'Sun', alt: p.alt, az: p.az, mag: -26.7, diameterArcsec: sunDiameterArcsec(t, obs) }
}

/** Those above the horizon and within reach of the visitor's gear, brightest first. */
export function smallVisitors(bodies: readonly SmallBody[], t: Date, obs: Observer, reach: number): Visitor[] {
  const m = eqjToHorMatrix(t, obs)
  return bodies
    .map((b) => ({ b, now: smallBodyAt(b, t, obs) }))
    .filter((x) => x.now.mag <= reach)
    .map(({ b, now }) => ({ id: `${b.kind}:${b.name}`, kind: b.kind, name: b.name, mag: now.mag, ...fixedAltAz(now.ra, now.dec, m) }))
    .filter((v) => v.alt > -1)
    .sort((a, b) => a.mag - b.mag)
}
