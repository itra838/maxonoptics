// Maps raw forecasts + ephemeris into the normalized 1–10 rendering variables.
//
//   cloudinessLevel      1 = clear            … 10 = overcast
//   lightPollutionLevel  1 = Bortle 1 desert  … 10 = Bortle 9 inner city
//   seeingLevel          1 = boiling          … 10 = rock-steady (sub-arcsecond)
//   transparencyLevel    1 = milky / hazy     … 10 = crystal clear
//   moonGlowLevel        1 = no Moon          … 10 = bright Moon high in the sky
//   humidityHazeLevel    1 = dry              … 10 = saturated / fog risk
import type { AstroForecast, HourlyWeather } from './weather'
import type { SkyVariables } from './types'

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const level = (v: number) => Math.round(clamp(v, 1, 10) * 10) / 10

export const VARIABLE_META: Record<keyof SkyVariables, { label: string; low: string; high: string }> = {
  cloudinessLevel: { label: 'Cloud cover', low: 'Clear', high: 'Overcast' },
  lightPollutionLevel: { label: 'Light pollution', low: 'Bortle 1', high: 'Bortle 9' },
  seeingLevel: { label: 'Seeing', low: 'Turbulent', high: 'Steady' },
  transparencyLevel: { label: 'Transparency', low: 'Milky', high: 'Crisp' },
  moonGlowLevel: { label: 'Moon glow', low: 'None', high: 'Bright' },
  humidityHazeLevel: { label: 'Humidity haze', low: 'Dry', high: 'Saturated' },
}

export function bortleToLevel(bortle: number): number {
  return level(1 + ((clamp(bortle, 1, 9) - 1) * 9) / 8)
}

export function levelToBortle(lp: number): number {
  return Math.round(1 + ((clamp(lp, 1, 10) - 1) * 8) / 9)
}

/** Seeing FWHM in arcseconds implied by seeingLevel (10 → 0.8″, 1 → 4″). */
export function seeingFwhmArcsec(seeingLevel: number): number {
  return 4 - ((clamp(seeingLevel, 1, 10) - 1) / 9) * 3.2
}

/** Rough Bortle estimate from settlement population (geocoder result). User can override. */
export function estimateBortle(population: number | null | undefined): number {
  if (population == null) return 5
  if (population >= 2_000_000) return 8
  if (population >= 500_000) return 7
  if (population >= 100_000) return 6
  if (population >= 20_000) return 5
  if (population >= 2_000) return 4
  return 3
}

export interface ConditionsAt {
  weather: HourlyWeather | null
  astro: AstroForecast | null
}

export interface MoonForVariables {
  alt: number
  illumination: number
}

export function deriveSkyVariables(c: ConditionsAt, moon: MoonForVariables, bortle: number): SkyVariables {
  const w = c.weather
  const a = c.astro
  // Cloud: blend Open-Meteo % with the 7Timer class when both exist (7Timer class k ≈ (k-1)·12 %).
  const omCloud = w?.cloudCover
  const stCloud = a ? clamp((a.cloudClass - 1) * 12.5, 0, 100) : undefined
  const cloudPct = omCloud != null && stCloud != null ? omCloud * 0.65 + stCloud * 0.35 : (omCloud ?? stCloud ?? 20)

  const seeing = a ? 10 - ((a.seeingClass - 1) * 9) / 7 : 5
  let transparency = a ? 10 - ((a.transparencyClass - 1) * 9) / 7 : 6
  const rh = w?.humidity ?? 60
  const visKm = w?.visibilityM != null ? w.visibilityM / 1000 : 24
  const haze = 1 + 9 * clamp((rh - 45) / 50, 0, 1) * 0.75 + 9 * clamp((20 - visKm) / 20, 0, 1) * 0.25
  // Very humid air also costs transparency even when 7Timer is optimistic.
  transparency = Math.min(transparency, 11 - haze * 0.6)

  const moonUp = clamp((moon.alt + 3) / 25, 0, 1)
  const moonGlow = 1 + 9 * moon.illumination * moonUp

  return {
    cloudinessLevel: level(1 + (cloudPct / 100) * 9),
    lightPollutionLevel: bortleToLevel(bortle),
    seeingLevel: level(seeing),
    transparencyLevel: level(transparency),
    moonGlowLevel: level(moonGlow),
    humidityHazeLevel: level(haze),
  }
}

export type DewRisk = 'low' | 'watch' | 'high'

export function dewRisk(w: HourlyWeather | null): { spread: number | null; risk: DewRisk } {
  if (!w) return { spread: null, risk: 'low' }
  const spread = Math.round((w.temperature - w.dewPoint) * 10) / 10
  return { spread, risk: spread <= 3 ? 'high' : spread <= 5 ? 'watch' : 'low' }
}

/** Naked-eye limiting magnitude at the zenith from the variables (used by renderer + scoring). */
export function limitingMagnitude(v: SkyVariables): number {
  const lp = (v.lightPollutionLevel - 1) / 9 // 0..1
  const moon = (v.moonGlowLevel - 1) / 9
  const trans = (10 - v.transparencyLevel) / 9
  const haze = (v.humidityHazeLevel - 1) / 9
  return clamp(7.4 - lp * 3.4 - moon * 1.4 - trans * 0.9 - haze * 0.5, 2, 7.6)
}
