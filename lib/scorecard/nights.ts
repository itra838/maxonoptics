// From hourly forecasts to nights.
import { makeObserver, nightWindow, type NightWindow } from '@/lib/astronomy/ephemeris'
import type { ForecastHistory } from '@/lib/astronomy/forecast-history'
import { dateKeyIn, eveningNoon, zonedToUtc } from '@/lib/astronomy/time'
import type { SkyConditionsPayload } from '@/lib/astronomy/weather'
import { CLEAR_CALL, type Place, type Rating } from './engine'

const HOUR = 3600000

export function noonOf(night: string, tz: string): Date {
  const [year, month, day] = night.split('-').map(Number)
  return zonedToUtc({ year, month, day, hour: 12, minute: 0 }, tz)
}
/** The evening most likely being scored: last night until 6 pm, then the one under way */
export const lastNight = (now: Date, tz: string) => dateKeyIn(eveningNoon(new Date(now.getTime() - 6 * HOUR), tz), tz)
export function shiftNight(night: string, days: number): string {
  const [y, m, d] = night.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Dark hours of a night, as whole hours after local noon */
export function darkHours(noon: Date, w: Pick<NightWindow, 'darkStart' | 'darkEnd'>): { start: number; end: number } {
  const start = Math.round((w.darkStart.getTime() - noon.getTime()) / HOUR)
  return { start, end: Math.max(start + 1, Math.round((w.darkEnd.getTime() - noon.getTime()) / HOUR)) }
}
export const windowOf = (p: Place, noon: Date) => nightWindow(noon, makeObserver(p.lat, p.lon))

type Series = (number | null)[]
/** Average over the hours, or null when fewer than half of them have a value */
function meanOf(series: Series, idx: number[]): number | null {
  const v = idx.map((i) => series[i]).filter((x): x is number => x !== null)
  return v.length && v.length * 2 >= idx.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}
const round = (x: number | null) => (x === null ? null : Math.round(x))

export interface NightForecast {
  /** The last run, then 1, 2 and 3 days ahead */
  cloud: (number | null)[]
  windKph: number | null
  dewGap: number | null
}
/** Every hour that starts inside the session counts once. */
export function nightForecast(h: ForecastHistory, noon: Date, start: number, end: number): NightForecast | null {
  const from = noon.getTime() + start * HOUR, to = noon.getTime() + end * HOUR
  const idx = h.t.flatMap((t, i) => (t >= from && t < to ? [i] : []))
  if (!idx.length || idx.length < (end - start) / 2) return null
  const wind = idx.map((i) => h.windKph[i]).filter((x): x is number => x !== null)
  const gaps = idx.flatMap((i) => (h.temperature[i] !== null && h.dewPoint[i] !== null ? [h.temperature[i]! - h.dewPoint[i]!] : []))
  return {
    cloud: h.cloud.map((s) => round(meanOf(s, idx))),
    windKph: wind.length ? Math.round(Math.max(...wind)) : null,
    dewGap: gaps.length ? Math.round(Math.max(0, Math.min(...gaps)) * 10) / 10 : null,
  }
}

export interface StripNight { night: string; cloud: (number | null)[] }
/** The finished nights the archive covers, oldest first, each averaged over its dark hours */
export function stripNights(h: ForecastHistory, p: Place, now: Date): StripNight[] {
  if (!h.t.length) return []
  const out: StripNight[] = []
  const last = dateKeyIn(now, p.timezone)
  for (let night = dateKeyIn(new Date(h.t[0]), p.timezone); night <= last; night = shiftNight(night, 1)) {
    const noon = noonOf(night, p.timezone)
    const w = windowOf(p, noon)
    if (w.darkEnd > now) break
    const { start, end } = darkHours(noon, w)
    const f = nightForecast(h, noon, start, end)
    if (f && f.cloud[0] !== null) out.push({ night, cloud: f.cloud })
  }
  return out
}

/** The last run at or under this still counts as a clear night that held */
export const HELD = 40
export interface Swing { lead: number; nights: number; change: number; clearCalls: number; held: number }
/** How far each earlier forecast ended up from the last one. Null when too few nights to say. */
export function swings(nights: StripNight[]): Swing[] | null {
  const rows = [1, 2, 3].map((lead) => {
    const both = nights.flatMap((n) => (n.cloud[0] !== null && n.cloud[lead] !== null ? [{ last: n.cloud[0], early: n.cloud[lead]! }] : []))
    const clear = both.filter((x) => x.early <= CLEAR_CALL)
    return {
      lead, nights: both.length, change: both.length ? both.reduce((a, x) => a + Math.abs(x.early - x.last), 0) / both.length : 0,
      clearCalls: clear.length, held: clear.filter((x) => x.last <= HELD).length,
    }
  })
  return rows[0].nights >= 10 ? rows.filter((r) => r.nights >= 10) : null
}

// 7Timer! classes run from 1 (best) to 8. Seeing: under 0.5" to over 2.5". Transparency: under 0.3 to over 1 magnitude per airmass.
const STEP: Rating[] = [5, 5, 4, 4, 3, 3, 2, 1]
export const ratingOfClass = (c: number): Rating => STEP[Math.min(8, Math.max(1, Math.round(c))) - 1]

export interface Tonight {
  night: string
  window: NightWindow
  cloud: number | null
  windKph: number | null
  dewGap: number | null
  seeing: Rating | null
  transparency: Rating | null
}
/** Tonight over its dark hours. Sources that did not answer give nothing: their stand-in values are never shown. */
export function tonightOf(c: SkyConditionsPayload, p: Place, noon: Date): Tonight {
  const w = windowOf(p, noon)
  const inside = <T extends { t: number }>(xs: T[], pad: number) => xs.filter((x) => x.t >= w.darkStart.getTime() - pad && x.t <= w.darkEnd.getTime() + pad)
  const hours = c.sources.openMeteo === 'live' ? inside(c.hourly, HOUR / 2) : []
  const astro = c.sources.sevenTimer === 'live' ? inside(c.astro, HOUR) : []
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
  const cls = (xs: number[]) => (xs.length ? ratingOfClass(mean(xs)!) : null)
  return {
    night: dateKeyIn(noon, p.timezone), window: w,
    cloud: round(mean(hours.map((h) => h.cloudCover))),
    windKph: hours.length ? Math.round(Math.max(...hours.map((h) => h.windKph))) : null,
    dewGap: hours.length ? Math.round(Math.max(0, Math.min(...hours.map((h) => h.temperature - h.dewPoint))) * 10) / 10 : null,
    seeing: cls(astro.map((a) => a.seeingClass)), transparency: cls(astro.map((a) => a.transparencyClass)),
  }
}
