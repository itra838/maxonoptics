// What earlier forecasts said about past nights, from Open-Meteo's Previous Runs API (zero API key).
// `_previous_day1` is the value predicted 24 hours before each hour. The plain variable is the last run
// before it: the forecast's final word, not a measurement of the sky.
// https://open-meteo.com/en/docs/previous-runs-api

export const HISTORY_DAYS = 60
export const LEADS = [1, 2, 3] as const

type Series = (number | null)[]
export interface ForecastHistory {
  timezone: string | null
  /** Hours as epoch ms (UTC) */
  t: number[]
  /** Cloud cover in %: the last run, then the forecasts made 1, 2 and 3 days ahead */
  cloud: [Series, Series, Series, Series]
  /** All made 1 day ahead */
  temperature: Series
  dewPoint: Series
  windKph: Series
}

const FIELDS = ['cloud_cover', ...LEADS.map((d) => `cloud_cover_previous_day${d}`), 'temperature_2m_previous_day1', 'dew_point_2m_previous_day1', 'wind_speed_10m_previous_day1']

export function historyUrl(lat: number, lon: number): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(2), longitude: lon.toFixed(2), hourly: FIELDS.join(','), timezone: 'auto', timeformat: 'unixtime',
    past_days: String(HISTORY_DAYS), forecast_days: '1', wind_speed_unit: 'kmh',
  })
  return `https://previous-runs-api.open-meteo.com/v1/forecast?${p}`
}

export function parseHistory(json: unknown): ForecastHistory {
  const j = json as { timezone?: unknown; hourly?: Record<string, unknown[]> }
  const h = j?.hourly
  if (!h || !Array.isArray(h.time) || !h.time.length) throw new Error('Previous runs: missing hourly data')
  const time = h.time
  const series = (name: string): Series => time.map((_, i) => {
    const v = h[name]?.[i]
    return typeof v === 'number' && Number.isFinite(v) ? v : null
  })
  const [now, d1, d2, d3, temperature, dewPoint, windKph] = FIELDS.map(series)
  if (d1.every((v) => v === null)) throw new Error('Previous runs: no earlier forecasts')
  return { timezone: typeof j.timezone === 'string' ? j.timezone : null, t: time.map((s) => Number(s) * 1000), cloud: [now, d1, d2, d3], temperature, dewPoint, windKph }
}

export async function fetchHistory(lat: number, lon: number): Promise<ForecastHistory> {
  const res = await fetch(historyUrl(lat, lon), { signal: AbortSignal.timeout(9000), headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`HTTP ${res.status} from the forecast archive`)
  return parseHistory(await res.json())
}
