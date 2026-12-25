// How good each moment of the night is for one target: how bright the sky behind it is, how much of
// its light the air lets through, and what that does to the exposure time.
//  · Moonlight: Krisciunas & Schaefer 1991, PASP 103, 1033 (V band).
//  · Air: extinction of 0.2 magnitudes per air mass, a common clear-sky value near sea level.
//  · Twilight: zenith brightness against the Sun's depth, read from the measurements of Patat et al. 2006, A&A 455, 385.
const D = Math.PI / 180
export const EXTINCTION = 0.2

/** Air mass for looking through the glowing sky (Krisciunas & Schaefer eq. 3). */
const skyMass = (alt: number) => 1 / Math.sqrt(1 - 0.96 * Math.cos(alt * D) ** 2)
/** Air mass for starlight (Kasten & Young 1989). */
export const airMass = (alt: number) => 1 / (Math.sin(Math.max(0, alt) * D) + 0.50572 * (Math.max(0, alt) + 6.07995) ** -1.6364)

/** nanoLamberts ↔ V magnitudes per square arcsecond. */
export const toNl = (mag: number) => 34.08 * Math.exp(20.7233 - 0.92104 * mag)
export const toMag = (nl: number) => (20.7233 - Math.log(nl / 34.08)) / 0.92104

/** Moonlight scattered into the view, nanoLamberts. `phase` is 0 at full Moon and 180 at new. */
export function moonGlow(o: { moonAlt: number; phase: number; sep: number; alt: number }): number {
  if (o.moonAlt <= 0 || o.alt <= 0) return 0
  const a = Math.abs(o.phase)
  const star = 10 ** (-0.4 * (3.84 + 0.026 * a + 4e-9 * a ** 4))
  const rho = Math.max(5, o.sep)
  const f = 10 ** 5.36 * (1.06 + Math.cos(rho * D) ** 2) + 10 ** (6.15 - rho / 40)
  return f * star * 10 ** (-0.4 * EXTINCTION * skyMass(o.moonAlt)) * (1 - 10 ** (-0.4 * EXTINCTION * skyMass(o.alt)))
}

const TWILIGHT: [number, number][] = [[-18, 23.5], [-16, 22], [-14, 20.4], [-12, 18.6], [-10, 16.4], [-8, 14.2], [-6, 11.8], [0, 6]]
function twilight(sunAlt: number): number {
  if (sunAlt <= -18) return 0
  const s = Math.min(0, sunAlt)
  const i = Math.max(1, TWILIGHT.findIndex(([a]) => a >= s))
  const [a0, m0] = TWILIGHT[i - 1]
  const [a1, m1] = TWILIGHT[i]
  return toNl(m0 + ((s - a0) / (a1 - a0)) * (m1 - m0))
}

export interface Moment {
  /** target and Moon altitude, their separation, Sun altitude: degrees */
  alt: number
  sunAlt: number
  moonAlt: number
  moonSep: number
  /** 0 at full Moon, 180 at new */
  moonPhase: number
}

/** Brightness of the sky behind the target, mag per square arcsecond, for a site this dark overhead. */
export function skyBehind(m: Moment, siteSqm: number): number {
  const x = skyMass(Math.max(1, m.alt))
  const dark = toNl(siteSqm) * x * 10 ** (-0.4 * EXTINCTION * (x - 1))
  return toMag(dark + moonGlow({ moonAlt: m.moonAlt, phase: m.moonPhase, sep: m.moonSep, alt: m.alt }) + twilight(m.sunAlt))
}

/**
 * How fast light adds up compared with the best this site offers (overhead, dark, no Moon): 0.5 means
 * twice the time for the same result. For broadband photos where the sky sets the noise, the time
 * needed grows with sky brightness and falls with the square of the light that gets through.
 */
export function pace(m: Moment, siteSqm: number): number {
  if (m.alt <= 0) return 0
  const through = 10 ** (-0.4 * EXTINCTION * (airMass(m.alt) - 1))
  return Math.min(1, (through * through * toNl(siteSqm)) / toNl(skyBehind(m, siteSqm)))
}
