// The scorecard's arithmetic. Pure and deterministic.
//
// Nobody can judge cloud to the percent, so an answer is a range ("mostly clear" is 10 to 40%). A forecast
// inside the range counts as right. Outside it, the miss is the distance to the nearest edge, which makes
// every figure here a cautious one: the true miss is at least that large.

export type Rating = 1 | 2 | 3 | 4 | 5
export type CloudSeen = 0 | 1 | 2 | 3 | 4
export const CLOUD_SEEN: { value: CloudSeen; label: string; help: string; range: [number, number] }[] = [
  { value: 0, label: 'Clear', help: 'Under 10% cloud', range: [0, 10] },
  { value: 1, label: 'Mostly clear', help: '10 to 40%', range: [10, 40] },
  { value: 2, label: 'Half and half', help: '40 to 60%', range: [40, 60] },
  { value: 3, label: 'Mostly cloudy', help: '60 to 90%', range: [60, 90] },
  { value: 4, label: 'Overcast', help: 'Over 90%', range: [90, 100] },
]
export const SEEING: Record<Rating, string> = { 1: 'Boiling', 2: 'Poor', 3: 'Average', 4: 'Good', 5: 'Steady' }
export const TRANSPARENCY: Record<Rating, string> = { 1: 'Milky', 2: 'Hazy', 3: 'Average', 4: 'Clear', 5: 'Crisp' }

export type LostTo = 'cloud' | 'dew' | 'wind' | 'seeing' | 'power' | 'gear' | 'self'
export const LOST: { id: LostTo; label: string }[] = [
  { id: 'cloud', label: 'Clouds' }, { id: 'dew', label: 'Dew or frost' }, { id: 'wind', label: 'Wind' }, { id: 'seeing', label: 'Blurry stars' },
  { id: 'power', label: 'Power ran out' }, { id: 'gear', label: 'Gear trouble' }, { id: 'self', label: 'Cold or tired' },
]

export type SourceId = 'auto' | 'csc' | 'astrospheric' | '7timer' | 'app'
export const SOURCES: { id: SourceId; label: string; name: string }[] = [
  { id: 'auto', label: 'Open-Meteo, the day before (filled in)', name: 'Open-Meteo' },
  { id: 'csc', label: 'Clear Sky Chart (type it in)', name: 'Clear Sky Chart' },
  { id: 'astrospheric', label: 'Astrospheric (type it in)', name: 'Astrospheric' },
  { id: '7timer', label: '7Timer! (type it in)', name: '7Timer!' },
  { id: 'app', label: 'Another weather app (type it in)', name: 'your weather app' },
]

export interface Place { label: string; lat: number; lon: number; timezone: string }
export interface Session {
  /** Local date of the evening, YYYY-MM-DD */
  night: string
  place: Place
  /** Whole hours after local noon of `night` */
  start: number
  end: number
  source: SourceId
  forecast: {
    cloud: number
    /** Cloud predicted 1, 2 and 3 days ahead. Only with the automatic source. */
    leads?: (number | null)[]
    seeing?: Rating
    transparency?: Rating
    windKph?: number
    /** Smallest gap between air temperature and dew point, °C */
    dewGap?: number
  }
  seen: { cloud: CloudSeen; seeing?: Rating; transparency?: Rating }
  /** Hours the gear was in use. Null for a night spent indoors with a look at the sky. */
  usedHours: number | null
  lost: LostTo[]
  note: string
}

/** Above zero: more cloud than promised. Below zero: less. Zero: the forecast was inside what you saw. */
export function cloudMiss(forecast: number, seen: CloudSeen): number {
  const [lo, hi] = CLOUD_SEEN[seen].range
  return forecast < lo ? lo - forecast : forecast > hi ? hi - forecast : 0
}

export interface ScorePart { id: 'cloud' | 'seeing' | 'transparency'; label: string; points: number; weight: number }
const WEIGHT = { cloud: 60, seeing: 20, transparency: 20 }

export function scoreNight(s: Pick<Session, 'forecast' | 'seen'>): { score: number; parts: ScorePart[] } {
  const parts: ScorePart[] = [{ id: 'cloud', label: 'Cloud', points: Math.round(100 - Math.abs(cloudMiss(s.forecast.cloud, s.seen.cloud))), weight: WEIGHT.cloud }]
  for (const id of ['seeing', 'transparency'] as const) {
    const f = s.forecast[id], o = s.seen[id]
    if (f && o) parts.push({ id, label: id === 'seeing' ? 'Seeing' : 'Transparency', points: 100 - 25 * Math.abs(f - o), weight: WEIGHT[id] })
  }
  const total = parts.reduce((w, p) => w + p.weight, 0)
  return { score: Math.round(parts.reduce((a, p) => a + p.points * p.weight, 0) / total), parts }
}

/** Two-sided 95% points of Student's t, for 4 to 30 degrees of freedom */
const T95 = [2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042]
export const MIN_NIGHTS = 5
/** A lean smaller than this changes nobody's plans */
export const MIN_LEAN = 5
export const CLEAR_CALL = 30
export const CLOUDY_CALL = 70

export type Verdict = 'early' | 'gloomy' | 'rosy' | 'fair' | 'mixed'
export interface Bias {
  n: number
  verdict: Verdict
  /** Average signed miss in points */
  mean: number
  /** Half-width of the 95% range around the average. Null before there are enough nights. */
  margin: number | null
  /** Average size of a miss, whichever way it went */
  size: number
  saidClear: { nights: number; right: number }
  saidCloudy: { nights: number; usable: number }
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

export function biasOf(sessions: Session[]): Bias {
  const misses = sessions.map((s) => cloudMiss(s.forecast.cloud, s.seen.cloud))
  const n = misses.length
  const mean = avg(misses)
  const size = avg(misses.map(Math.abs))
  const said = (test: (c: number) => boolean) => sessions.filter((s) => test(s.forecast.cloud))
  const clear = said((c) => c <= CLEAR_CALL), cloudy = said((c) => c >= CLOUDY_CALL)
  let margin: number | null = null
  let verdict: Verdict = 'early'
  if (n >= MIN_NIGHTS) {
    const sd = Math.sqrt(misses.reduce((a, m) => a + (m - mean) ** 2, 0) / (n - 1))
    margin = (T95[Math.min(n - 5, T95.length - 1)] * sd) / Math.sqrt(n)
    const leans = Math.abs(mean) >= MIN_LEAN && Math.abs(mean) > margin
    verdict = leans ? (mean < 0 ? 'gloomy' : 'rosy') : size < 10 ? 'fair' : 'mixed'
  }
  return {
    n, verdict, mean, margin, size,
    saidClear: { nights: clear.length, right: clear.filter((s) => s.seen.cloud <= 1).length },
    saidCloudy: { nights: cloudy.length, usable: cloudy.filter((s) => s.seen.cloud <= 2).length },
  }
}

/** Tonight's forecast moved by a proven lean. Null while there is none, so chance never changes a plan. */
export const corrected = (cloud: number, b: Bias): number | null =>
  b.verdict === 'gloomy' || b.verdict === 'rosy' ? Math.round(Math.min(100, Math.max(0, cloud + b.mean))) : null

/** Average miss of the forecasts made 1, 2 and 3 days ahead, on nights that have all three */
export function missByLead(sessions: Session[]): { n: number; miss: number[] } | null {
  const full = sessions.flatMap((s) => {
    const l = s.forecast.leads
    return l?.length === 3 && l.every((x): x is number => x !== null) ? [l.map((x) => Math.abs(cloudMiss(x, s.seen.cloud)))] : []
  })
  return full.length >= MIN_NIGHTS ? { n: full.length, miss: [0, 1, 2].map((i) => avg(full.map((x) => x[i]))) } : null
}

/** Average seen minus forecast, in steps of the five-step scale */
export function stepBias(sessions: Session[], id: 'seeing' | 'transparency'): { n: number; mean: number } | null {
  const d = sessions.flatMap((s) => (s.forecast[id] && s.seen[id] ? [s.seen[id]! - s.forecast[id]!] : []))
  return d.length >= MIN_NIGHTS ? { n: d.length, mean: avg(d) } : null
}

export function timeKept(sessions: Session[]): { out: number; used: number; planned: number; lost: { id: LostTo; label: string; nights: number }[] } {
  const out = sessions.filter((s) => s.usedHours !== null)
  return {
    out: out.length,
    used: out.reduce((a, s) => a + s.usedHours!, 0),
    planned: out.reduce((a, s) => a + s.end - s.start, 0),
    lost: LOST.map((l) => ({ ...l, nights: out.filter((s) => s.lost.includes(l.id)).length })).filter((l) => l.nights > 0).sort((a, b) => b.nights - a.nights),
  }
}

const RAD = Math.PI / 180
export function distanceKm(a: Pick<Place, 'lat' | 'lon'>, b: Pick<Place, 'lat' | 'lon'>): number {
  const h = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
}
/** A lean belongs to one place. Nights farther apart than this are kept in separate records. */
export const SAME_SITE_KM = 25
export const atSite = (sessions: Session[], p: Pick<Place, 'lat' | 'lon'>) => sessions.filter((s) => distanceKm(s.place, p) <= SAME_SITE_KM)
