// Weather + astro-seeing sources (zero API keys), normalized into one payload.
//   Open-Meteo  — hourly cloud, humidity, temperature, dew point, wind, gusts, rain chance, visibility (primary).
//                 Free tier is non-commercial; production needs Open-Meteo's commercial plan,
//                 or swap to NOAA/NWS api.weather.gov for a US-only launch.
//   7Timer! ASTRO — 3-hourly seeing, transparency, cloud cover class, lifted index (72 h).
// Fetchers run server-side only (route handler); parsers are pure and unit-testable.

export interface HourlyWeather {
  /** epoch ms (UTC) */
  t: number
  cloudCover: number // %
  humidity: number // %
  temperature: number // °C
  dewPoint: number // °C
  windKph: number
  visibilityM: number | null
  /** strongest gust in the hour, km/h; missing when the source gave none */
  gustKph?: number | null
  /** chance of rain or snow in the hour, % */
  rainPct?: number | null
}

export interface AstroForecast {
  t: number
  /** 7Timer class 1 (0–6 %) … 9 (94–100 %) */
  cloudClass: number
  /** 1 (< 0.5″) … 8 (> 2.5″) */
  seeingClass: number
  /** 1 (< 0.3 mag/airmass) … 8 (> 1 mag/airmass) */
  transparencyClass: number
  liftedIndex: number
}

export type SourceStatus = 'live' | 'fallback'

export interface SkyConditionsPayload {
  lat: number
  lon: number
  timezone: string | null
  hourly: HourlyWeather[]
  astro: AstroForecast[]
  sources: { openMeteo: SourceStatus; sevenTimer: SourceStatus }
  fetchedAt: string
}

const TIMEOUT_MS = 6000

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'user-agent': 'MaxonOptics-SkyPlanner/1.0', accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`)
  // 7Timer sometimes sends JSON as text/html; parse manually.
  return JSON.parse(await res.text())
}

export function openMeteoUrl(lat: number, lon: number): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(3),
    longitude: lon.toFixed(3),
    hourly: 'cloud_cover,relative_humidity_2m,temperature_2m,dew_point_2m,wind_speed_10m,visibility,wind_gusts_10m,precipitation_probability',
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: '7',
    wind_speed_unit: 'kmh',
  })
  return `https://api.open-meteo.com/v1/forecast?${p}`
}

export function sevenTimerUrl(lat: number, lon: number): string {
  return `http://www.7timer.info/bin/api.pl?lon=${lon.toFixed(3)}&lat=${lat.toFixed(3)}&product=astro&output=json`
}

const num = (v: unknown, d = NaN) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const orNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export function parseOpenMeteo(json: unknown): { timezone: string | null; hourly: HourlyWeather[] } {
  const j = json as { timezone?: unknown; hourly?: Record<string, unknown[]> }
  const h = j?.hourly
  if (!h || !Array.isArray(h.time)) throw new Error('Open-Meteo: missing hourly data')
  const out: HourlyWeather[] = []
  for (let i = 0; i < h.time.length; i++) {
    const t = num(h.time[i]) * 1000
    const cloud = num(h.cloud_cover?.[i])
    if (!Number.isFinite(t) || !Number.isFinite(cloud)) continue
    const temperature = num(h.temperature_2m?.[i], 10)
    out.push({
      t,
      cloudCover: cloud,
      humidity: num(h.relative_humidity_2m?.[i], 60),
      temperature,
      dewPoint: num(h.dew_point_2m?.[i], temperature - 6),
      windKph: num(h.wind_speed_10m?.[i], 8),
      visibilityM: orNull(h.visibility?.[i]),
      gustKph: orNull(h.wind_gusts_10m?.[i]),
      rainPct: orNull(h.precipitation_probability?.[i]),
    })
  }
  if (!out.length) throw new Error('Open-Meteo: empty hourly data')
  return { timezone: typeof j.timezone === 'string' ? j.timezone : null, hourly: out }
}

/** 7Timer `init` is "YYYYMMDDHH" in UTC; each point is `timepoint` hours after it. */
export function parseSevenTimer(json: unknown): AstroForecast[] {
  const j = json as { init?: unknown; dataseries?: unknown[] }
  const init = String(j?.init ?? '')
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})$/.exec(init)
  if (!m || !Array.isArray(j.dataseries)) throw new Error('7Timer: unexpected payload')
  const t0 = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4])
  const out: AstroForecast[] = []
  for (const raw of j.dataseries) {
    const d = raw as Record<string, unknown>
    const tp = num(d.timepoint)
    const seeing = num(d.seeing)
    const transparency = num(d.transparency)
    const cloud = num(d.cloudcover)
    // 7Timer uses -9999 for missing values.
    if (!Number.isFinite(tp) || seeing < 1 || transparency < 1 || cloud < 1) continue
    out.push({ t: t0 + tp * 3600000, cloudClass: cloud, seeingClass: seeing, transparencyClass: transparency, liftedIndex: num(d.lifted_index, 0) })
  }
  if (!out.length) throw new Error('7Timer: no usable points')
  return out
}

export async function fetchOpenMeteo(lat: number, lon: number) {
  return parseOpenMeteo(await getJson(openMeteoUrl(lat, lon)))
}

export async function fetchSevenTimer(lat: number, lon: number) {
  return parseSevenTimer(await getJson(sevenTimerUrl(lat, lon)))
}

/** Neutral "typical clear night" values used when a source is unreachable. Flagged as fallback in the UI. */
export function fallbackHourly(from: number): HourlyWeather[] {
  const start = Math.floor(from / 3600000) * 3600000 - 12 * 3600000
  return Array.from({ length: 7 * 24 }, (_, i) => ({
    t: start + i * 3600000,
    cloudCover: 20,
    humidity: 60,
    temperature: 10,
    dewPoint: 3,
    windKph: 8,
    visibilityM: 24000,
  }))
}

export function fallbackAstro(from: number): AstroForecast[] {
  const start = Math.floor(from / 10800000) * 10800000 - 12 * 3600000
  return Array.from({ length: 30 }, (_, i) => ({
    t: start + i * 10800000,
    cloudClass: 2,
    seeingClass: 4,
    transparencyClass: 3,
    liftedIndex: 6,
  }))
}

/** Nearest sample to `t` (no interpolation needed at hourly/3-hourly resolution). */
export function sampleAt<T extends { t: number }>(series: readonly T[], t: number): T | null {
  let best: T | null = null
  let bestD = Infinity
  for (const s of series) {
    const d = Math.abs(s.t - t)
    if (d < bestD) {
      bestD = d
      best = s
    }
  }
  return best
}

/** True if `t` is within the series' coverage (± half a step). */
export function covers<T extends { t: number }>(series: readonly T[], t: number, stepMs: number): boolean {
  if (!series.length) return false
  return t >= series[0].t - stepMs / 2 && t <= series[series.length - 1].t + stepMs / 2
}
