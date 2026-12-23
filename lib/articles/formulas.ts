// The published formulas behind the figures and calculators in the articles.
// Each one is checked in tests/articles/formulas.test.ts against numbers printed in the paper it comes from.

const RAD = Math.PI / 180
export const ARCSEC = 206265

/* Eyepieces and brightness (geometry) */

/** Width of the light beam leaving the eyepiece, mm. */
export const exitPupil = (apertureMm: number, power: number) => apertureMm / power

/** Brightness of a nebula in the eyepiece compared with the naked eye. It can never pass 1. */
export const surfaceBrightness = (exitPupilMm: number, eyePupilMm = 7) => (Math.min(exitPupilMm, eyePupilMm) / eyePupilMm) ** 2

/* Moonlight: Krisciunas & Schaefer 1991 */

const airmassKS = (z: number) => (1 - 0.96 * Math.sin(z * RAD) ** 2) ** -0.5
const nanoLamberts = (mag: number) => 34.08 * Math.exp(20.7233 - 0.92104 * mag)

export interface MoonSky { phaseAngle: number; separation: number; moonZenith: number; targetZenith: number; darkSky: number; extinction?: number }

/** How many magnitudes per square arcsecond brighter the Moon makes the sky. Returned as a positive number. */
export function moonlight({ phaseAngle, separation, moonZenith, targetZenith, darkSky, extinction: k = 0.172 }: MoonSky) {
  const illuminance = 10 ** (-0.4 * (3.84 + 0.026 * Math.abs(phaseAngle) + 4e-9 * phaseAngle ** 4))
  const scatter = 10 ** 5.36 * (1.06 + Math.cos(separation * RAD) ** 2) + 10 ** (6.15 - separation / 40)
  const x = airmassKS(targetZenith)
  const moon = scatter * illuminance * 10 ** (-0.4 * k * airmassKS(moonZenith)) * (1 - 10 ** (-0.4 * k * x))
  const dark = nanoLamberts(darkSky) * 10 ** (-0.4 * k * (x - 1)) * x
  return 2.5 * Math.log10((moon + dark) / dark)
}

/** Extra exposure for the same signal-to-noise when the sky is the main noise source. */
export const exposureFactor = (brighterBy: number) => 10 ** (0.4 * brighterBy)

/* Mirror seeing: Racine, Salmon, Cowley & Sovka 1991 */

/** Blur added by a mirror warmer than the air, arcseconds. */
export const mirrorSeeing = (warmerBy: number) => (warmerBy > 0 ? 0.4 * warmerBy ** 1.2 : 0)
/** Independent layers of turbulence add by the 5/3 power. */
export const combineSeeing = (...blurs: number[]) => blurs.reduce((s, b) => s + b ** (5 / 3), 0) ** 0.6

/* Twinkling: Young's approximation with the median correction from Osborn et al. 2015 */

/** Typical brightness flicker as a fraction, for exposures longer than a moment. */
export const flicker = (apertureM: number, seconds: number, altitude: number, siteM = 0) =>
  1.5 * Math.sqrt(10e-6 * apertureM ** (-4 / 3) / seconds * (1 / Math.sin(altitude * RAD)) ** 3 * Math.exp((-2 * siteM) / 8000))

/* Seeing and resolution: Fried 1966, Racine 1996 */

/** Fried's length r0 in metres, from the seeing width in arcseconds. */
export const friedLength = (seeing: number, wavelengthNm = 500) => (0.976 * wavelengthNm * 1e-9 * ARCSEC) / seeing
/** Seeing measured at 500 nm, seen at another colour. */
export const friedLengthAt = (seeing500: number, wavelengthNm: number) => friedLength(seeing500) * (wavelengthNm / 500) ** 1.2

const airyMtf = (v: number) => (v >= 1 ? 0 : (2 / Math.PI) * (Math.acos(v) - v * Math.sqrt(1 - v * v)))

function besselJ0(x: number) {
  if (x < 8) {
    const y = x * x
    return (57568490574 + y * (-13362590354 + y * (651619640.7 + y * (-11214424.18 + y * (77392.33017 - y * 184.9052456))))) / (57568490411 + y * (1029532985 + y * (9494680.718 + y * (59272.64853 + y * (267.8532712 + y)))))
  }
  const z = 8 / x, y = z * z, a = x - 0.785398164
  return Math.sqrt(0.636619772 / x) * (Math.cos(a) * (1 + y * (-0.1098628627e-2 + y * (0.2734510407e-4 - y * 0.2073370639e-5))) - z * Math.sin(a) * (-0.1562499995e-1 + y * (0.1430488765e-3 - y * 0.6911147651e-5)))
}

/**
 * Width (FWHM, arcseconds) of a star through a perfect telescope and Kolmogorov seeing.
 * `short` removes the wander of the image, as Fried does for a very short exposure in the near field.
 */
export function starWidth(apertureM: number, seeing: number, { short = false, wavelengthNm = 500 } = {}) {
  const ratio = apertureM / friedLength(seeing, wavelengthNm)
  const steps = 400
  const otf = Array.from({ length: steps }, (_, i) => {
    const v = (i + 0.5) / steps
    return airyMtf(v) * Math.exp(-3.44 * (v * ratio) ** (5 / 3) * (short ? 1 - v ** (1 / 3) : 1)) * v
  })
  // Angles in units of wavelength / aperture.
  const at = (theta: number) => otf.reduce((s, o, i) => s + o * besselJ0(2 * Math.PI * theta * ((i + 0.5) / steps)), 0)
  const half = at(0) / 2
  let lo = 0, hi = 0.1
  while (at(hi) > half) { lo = hi; hi *= 1.25 }
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (at(mid) > half) lo = mid; else hi = mid }
  return (lo + hi) * (wavelengthNm * 1e-9 / apertureM) * ARCSEC
}

/* Lucky imaging: Fried 1978 */

/** Chance that one very short frame is close to diffraction-limited. The formula holds from D/r0 of about 3.5. */
export const luckyChance = (ratio: number) => Math.min(1, 5.6 * Math.exp(-0.1557 * ratio ** 2))

/* Interference filters in a converging beam: Lissberger; Chroma */

/** Half-angle of the light cone, degrees. */
export const coneAngle = (focalRatio: number) => Math.atan(1 / (2 * focalRatio)) / RAD
/** Shift of a filter's center, nm, averaged over the cone. Negative means bluer. Effective index 2.0 matches Chroma's figures. */
export function filterShift(focalRatio: number, wavelengthNm = 656.3, index = 2) {
  const s = Math.sin(coneAngle(focalRatio) * RAD) / index
  return (wavelengthNm * (Math.sqrt(1 - s * s) - 1)) / 2
}
/** Shift for the steepest ray, at the edge of the cone. */
export const edgeShift = (focalRatio: number, wavelengthNm = 656.3, index = 2) => 2 * filterShift(focalRatio, wavelengthNm, index)

/* Central obstruction: O'Neill 1956 */

const overlap = (d: number, r: number, s: number) => {
  if (d >= r + s) return 0
  if (d <= Math.abs(r - s)) return Math.PI * Math.min(r, s) ** 2
  const a = Math.acos((d * d + r * r - s * s) / (2 * d * r)), b = Math.acos((d * d + s * s - r * r) / (2 * d * s))
  return r * r * (a - Math.sin(2 * a) / 2) + s * s * (b - Math.sin(2 * b) / 2)
}
/** Contrast kept at a detail size, where 1 on `v` is the finest detail the aperture can show. */
export const obstructedMtf = (v: number, e: number) =>
  Math.max(0, (overlap(2 * v, 1, 1) + overlap(2 * v, e, e) - 2 * overlap(2 * v, 1, e)) / (Math.PI * (1 - e * e)))

/* Mirror smoothness: Harvey, Choi, Schroeder & Duparre 2012 */

/** Share of reflected light scattered by a surface with this roughness (nm rms), light arriving head-on. */
export const scatterShare = (roughnessNm: number, wavelengthNm = 550) => 1 - Math.exp(-(((4 * Math.PI * roughnessNm) / wavelengthNm) ** 2))

/* Atmospheric dispersion: Filippenko 1982 */

export interface Air { pressure: number; temperature: number; vapour: number }
/** Filippenko's standard conditions, about 2 km up. Pressures in mm of mercury. */
export const MOUNTAIN: Air = { pressure: 600, temperature: 7, vapour: 8 }
export const SEA_LEVEL: Air = { pressure: 760, temperature: 10, vapour: 7 }

function refractivity(nm: number, { pressure: p, temperature: t, vapour: f }: Air) {
  const s = (1000 / nm) ** 2
  const dry = (64.328 + 29498.1 / (146 - s) + 255.4 / (41 - s)) * ((p * (1 + (1.049 - 0.0157 * t) * 1e-6 * p)) / (720.883 * (1 + 0.003661 * t)))
  return (dry - ((0.0624 - 0.00068 * s) / (1 + 0.003661 * t)) * f) * 1e-6
}
/** How far apart two colours land, arcseconds. */
export const dispersion = (altitude: number, blueNm: number, redNm: number, air: Air = SEA_LEVEL) =>
  (ARCSEC * (refractivity(blueNm, air) - refractivity(redNm, air))) / Math.tan(altitude * RAD)

/* Sampling (geometry) */

/** Angle covered by one pixel, arcseconds. */
export const pixelScale = (pixelUm: number, focalMm: number) => (ARCSEC / 1000) * (pixelUm / focalMm)
/** Dawes' limit, arcseconds. */
export const dawes = (apertureMm: number) => 116 / apertureMm
