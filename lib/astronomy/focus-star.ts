// Bright stars to focus on near a target: high enough to be steady, single, and close to where the
// telescope goes next.
import type { Observer } from 'astronomy-engine'
import { eqjToHorMatrix, eqjVector, horToAltAz, rotate, separationDeg } from './ephemeris'
import { horizonAltitude, type Horizon } from './horizon'
import { localSidereal } from './polar-align'
import { starFacts } from './sky-index'
import { STARS } from './star-catalog'

/**
 * Bright stars that are two similar stars close together (up to about 20″), which spoils a focus
 * pattern. Bayer letter and constellation, from the well-known showpiece doubles.
 */
export const CLOSE_DOUBLES = new Set(
  ('α Gem,α1 Gem,ζ UMa,γ Leo,γ1 Leo,ε Boo,γ And,γ1 And,α Her,α1 Her,α Cru,α1 Cru,α Cen,α1 Cen,γ Vir,β Mon,β Sco,β1 Sco,ξ Sco,γ Ari,γ1 Ari,α CVn,α2 CVn,γ Cen,γ Del,γ2 Del,δ Cyg,η Cas,ι Cas,θ Eri,θ1 Eri,ζ Ori,ζ Her,' +
    'η Ori,λ Ori,σ Ori,α Psc,ε Lyr,ε1 Lyr,ε2 Lyr,ζ Cnc,ζ1 Cnc,ζ Aqr,ζ1 Aqr,γ Cet,ξ UMa,θ Aur,ε Hya,β Mus,γ Lup,ε Lup,π Lup,υ Car,β Cep,ι Leo,η CrB,δ Ser,θ Ser,θ1 Ser,μ Vel,α For,κ Pup,κ1 Pup,μ Cyg,μ1 Cyg,ξ Boo,ο Cep,ε Ari,β Phe,τ Oph,70 Oph,η Oph').split(','),
)
/** Bayer letter with its number, and constellation: "γ1 And". */
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const plain = (s: string) => s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => String(SUP.indexOf(c)))
export function isCloseDouble(hip: number): boolean {
  const f = starFacts(hip)
  return !!f?.bayer && !!f.con && CLOSE_DOUBLES.has(`${plain(f.bayer.split(' ')[0])} ${f.con}`)
}

export interface FocusStar {
  hip: number
  name: string
  ra: number
  dec: number
  mag: number
  alt: number
  az: number
  /** from the target, degrees */
  sep: number
  /** reaching it doesn't cross the meridian, so a German mount needs no flip */
  sameSide: boolean
}

const MIN_ALT = 35
/** Closer than this a star belongs to the target, degrees. */
const OWN = 0.35

/** Up to `n` stars, best first, none behind the visitor's own horizon. `ra` in hours, both J2000. */
export function focusStars(ra: number, dec: number, date: Date, obs: Observer, n = 3, horizon?: Horizon | null): FocusStar[] {
  const m = eqjToHorMatrix(date, obs)
  const t = horToAltAz(rotate(m, eqjVector(ra, dec)))
  const lst = localSidereal(date, obs)
  const west = (r: number) => (((lst - r) % 24) + 24) % 24 < 12
  const found: (FocusStar & { cost: number })[] = []
  for (const s of STARS) {
    if (s.mag > 4) break
    if (!s.hip || isCloseDouble(s.hip)) continue
    const h = horToAltAz(rotate(m, eqjVector(s.ra, s.dec)))
    if (h.alt < MIN_ALT || h.alt > 88 || h.alt <= horizonAltitude(horizon, h.az)) continue
    const sep = separationDeg(h.alt, h.az, t.alt, t.az)
    // Not the target itself or its close companion, like Alcor beside Mizar.
    if (sep > 60 || sep < OWN) continue
    const sameSide = west(s.ra) === west(ra)
    // Magnitude 1 to 3 is easy to find and to see a pattern on. Close by saves time and flexure.
    const cost = sep / 10 + Math.max(0, s.mag - 2.5) * 1.6 + Math.max(0, 50 - h.alt) / 12 + (sameSide ? 0 : 1.5)
    found.push({ hip: s.hip, name: starFacts(s.hip)?.display ?? `HIP ${s.hip}`, ra: s.ra, dec: s.dec, mag: s.mag, alt: h.alt, az: h.az, sep, sameSide, cost })
  }
  return found.sort((a, b) => a.cost - b.cost).slice(0, n).map((s) => ({ hip: s.hip, name: s.name, ra: s.ra, dec: s.dec, mag: s.mag, alt: s.alt, az: s.az, sep: s.sep, sameSide: s.sameSide }))
}
