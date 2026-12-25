// One pure function that turns (profile, forecast, time, overrides) into everything the dashboard draws.
import { DEEP_SKY, SOLAR_SYSTEM } from '@/lib/astronomy/catalog'
import {
  bodyAltAz,
  eqjToHorMatrix,
  horToGalMatrix,
  makeObserver,
  moonInfo,
  nightWindow,
  type MoonInfo,
  type NightWindow,
} from '@/lib/astronomy/ephemeris'
import { solarView } from '@/lib/astronomy/framing'
import { computeOptics, fieldOfView, type OpticsReadout } from '@/lib/astronomy/optics'
import { bestOf, scoreTargets, type ScoredTarget } from '@/lib/astronomy/scoring'
import type { SkyScene } from '@/lib/astronomy/sky-renderer'
import { deriveSkyVariables, dewRisk, levelToBortle, type DewRisk } from '@/lib/astronomy/sky-variables'
import { eveningNoon } from '@/lib/astronomy/time'
import type { DeepSkyObject, PlannerProfile, SkyVariables } from '@/lib/astronomy/types'
import { covers, sampleAt, type HourlyWeather, type SkyConditionsPayload } from '@/lib/astronomy/weather'

export interface HourCell {
  t: Date
  cloud: number | null // %
  seeing: number | null // 1–10 (10 best)
  transparency: number | null // 1–10 (10 best)
  dewSpread: number | null
  /** km/h and %, only from a live forecast */
  gust: number | null
  rain: number | null
}

export interface SkyModel {
  window: NightWindow
  moon: MoonInfo
  sunAlt: number
  weatherAt: HourlyWeather | null
  forecastCovered: boolean
  autoVariables: SkyVariables
  variables: SkyVariables
  effectiveBortle: number
  dew: { spread: number | null; risk: DewRisk }
  optics: OpticsReadout
  targets: ScoredTarget[]
  hours: HourCell[]
  scene: SkyScene
}

export function buildSkyModel(args: {
  profile: PlannerProfile
  conditions: SkyConditionsPayload | null
  viewingTime: Date
  overrides: Partial<SkyVariables>
  selectedId: string | null
  showFigures: boolean
  /** the full OpenNGC list as targets, once loaded */
  extraDeepSky?: readonly DeepSkyObject[]
}): SkyModel {
  const { profile, conditions, viewingTime, overrides } = args
  const { lat, lon, timezone } = profile.location
  const obs = makeObserver(lat, lon)
  const noon = eveningNoon(viewingTime, timezone)
  const window = nightWindow(noon, obs)
  const moon = moonInfo(viewingTime, obs, noon)
  const sun = bodyAltAz('Sun', viewingTime, obs)
  const t = viewingTime.getTime()

  const hourly = conditions?.hourly ?? []
  const astro = conditions?.astro ?? []
  const forecastCovered = covers(hourly, t, 3600000)
  const weatherAt = forecastCovered ? sampleAt(hourly, t) : null
  const astroAt = covers(astro, t, 3 * 3600000) ? sampleAt(astro, t) : null

  const autoVariables = deriveSkyVariables({ weather: weatherAt, astro: astroAt }, moon, profile.location.bortle)
  const variables: SkyVariables = { ...autoVariables, ...overrides }
  const effectiveBortle = levelToBortle(variables.lightPollutionLevel)
  const dew = dewRisk(weatherAt)
  const optics = computeOptics(profile.hardware, variables.seeingLevel)

  const scoring = {
    obs,
    window,
    viewingTime,
    // A simulated Moon-glow level stands in for the real phase when ranking.
    moon: overrides.moonGlowLevel != null ? { ...moon, illumination: (overrides.moonGlowLevel - 1) / 9, alt: Math.max(moon.alt, overrides.moonGlowLevel > 1 ? 30 : moon.alt) } : moon,
    bortle: effectiveBortle,
    variables,
    hardware: profile.hardware,
    optics,
    horizon: profile.location.horizon,
  }
  // Scored once per sky state, not on every click, so the lists keep their identity (and their
  // memoised work) while the user selects things.
  const targets = scoreAll(args.extraDeepSky ?? NONE, scoring, JSON.stringify([lat, lon, timezone, t, variables, profile.hardware, scoring.moon, profile.location.horizon]))

  // Hourly strip across the dark window (plus an hour either side).
  const hours: HourCell[] = []
  const start = Math.floor((window.darkStart.getTime() - 3600000) / 3600000) * 3600000
  const end = window.darkEnd.getTime() + 3600000
  for (let h = start; h <= end && hours.length < 18; h += 3600000) {
    const w = covers(hourly, h, 3600000) ? sampleAt(hourly, h) : null
    const a = covers(astro, h, 3 * 3600000) ? sampleAt(astro, h) : null
    hours.push({
      t: new Date(h),
      cloud: w ? w.cloudCover : null,
      seeing: a ? Math.round(10 - ((a.seeingClass - 1) * 9) / 7) : null,
      transparency: a ? Math.round(10 - ((a.transparencyClass - 1) * 9) / 7) : null,
      dewSpread: w ? Math.round((w.temperature - w.dewPoint) * 10) / 10 : null,
      gust: w?.gustKph ?? null,
      rain: w?.rainPct ?? null,
    })
  }

  const rankById = new Map(targets.map((tg, i) => [tg.id, i]))
  const scene: SkyScene = {
    eqjToHor: eqjToHorMatrix(viewingTime, obs),
    horToGal: horToGalMatrix(viewingTime, obs),
    sun: { alt: sun.alt, az: sun.az },
    moon: { alt: moon.alt, az: moon.az, view: solarView('Moon', viewingTime, obs) },
    planets: SOLAR_SYSTEM.filter((s) => s.type === 'planet').map((s) => {
      const p = bodyAltAz(s.body, viewingTime, obs)
      return { id: s.id, name: s.name, alt: p.alt, az: p.az, view: solarView(s.body, viewingTime, obs) }
    }),
    targets: bestOf(targets.filter((tg) => tg.type !== 'planet' && tg.type !== 'moon'), 24)
      .concat(targets.filter((tg) => tg.id === args.selectedId && (tg.type === 'planet' || tg.type === 'moon')))
      .concat(args.selectedId && !bestOf(targets.filter((x) => x.type !== 'planet' && x.type !== 'moon'), 24).some((x) => x.id === args.selectedId) ? targets.filter((x) => x.id === args.selectedId && x.type !== 'planet' && x.type !== 'moon') : [])
      .map((tg) => ({ id: tg.id, name: tg.name, alt: tg.altNow, az: tg.azNow, type: tg.type, sizeArcmin: tg.sizeArcmin, mag: tg.mag, rank: rankById.get(tg.id) ?? 99, ra: tg.ra, dec: tg.dec, pa: tg.pa })),
    selectedId: args.selectedId,
    frame: profile.hardware.mode === 'naked-eye' ? null : fieldOfView(optics),
    variables,
    showFigures: args.showFigures,
    catalog: args.extraDeepSky,
  }

  return { window, moon, sunAlt: sun.alt, weatherAt, forecastCovered, autoVariables, variables, effectiveBortle, dew, optics, targets, hours, scene }
}

const NONE: readonly DeepSkyObject[] = []
const scoreCache: { list: readonly DeepSkyObject[]; key: string; out: ScoredTarget[] }[] = []
function scoreAll(list: readonly DeepSkyObject[], ctx: Parameters<typeof scoreTargets>[2], key: string): ScoredTarget[] {
  const hit = scoreCache.find((c) => c.list === list && c.key === key)
  if (hit) return hit.out
  const curated = scoreTargets(DEEP_SKY, SOLAR_SYSTEM, ctx)
  const out = list.length ? mergeRanked(curated, scoreTargets(list, [], ctx)) : curated
  scoreCache.unshift({ list, key, out })
  scoreCache.length = Math.min(scoreCache.length, 4)
  return out
}

/** Merge two score-sorted lists, keeping the same order rule as scoreTargets. */
function mergeRanked(a: ScoredTarget[], b: ScoredTarget[]): ScoredTarget[] {
  const out: ScoredTarget[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    const x = a[i]
    const y = b[j]
    if (!y || (x && (x.score > y.score || (x.score === y.score && x.name.localeCompare(y.name) <= 0)))) out.push(a[i++])
    else out.push(b[j++])
  }
  return out
}
