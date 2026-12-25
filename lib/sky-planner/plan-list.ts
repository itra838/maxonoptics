// "My list" as a night plan. The list, the telescope page and the Photos step all plan through here,
// so they show the same times.
import type { Observer } from 'astronomy-engine'
import type { NightWindow } from '@/lib/astronomy/ephemeris'
import { usableHour } from '@/lib/astronomy/go-nogo'
import type { Horizon } from '@/lib/astronomy/horizon'
import { planNight, solarSunLimit, type NightTarget, type NightTimeline, type NoTime } from '@/lib/astronomy/night-plan'
import { isLine } from '@/lib/astronomy/exposure'
import { covers, sampleAt, type HourlyWeather } from '@/lib/astronomy/weather'
import { wantHours } from './session'
import type { PlanSettings, SavedTarget } from './target-list'

const HOUR = 3600000
/** The Moon and planets don't need half the night: an hour covers looking, and several videos. */
const SOLAR_HOURS = 1

/**
 * Says whether the forecast rules an hour out, by the same limits as the go or no-go line: clouds,
 * strong gusts or rain. Null when it doesn't reach this night.
 */
export function cloudyFrom(hourly: readonly HourlyWeather[], w: Pick<NightWindow, 'darkStart' | 'darkEnd'>): ((t: Date) => boolean) | null {
  if (!covers(hourly, w.darkStart.getTime(), HOUR) && !covers(hourly, w.darkEnd.getTime(), HOUR)) return null
  return (t) => {
    const h = Math.floor(t.getTime() / HOUR) * HOUR
    if (!covers(hourly, h, HOUR)) return false
    const x = sampleAt(hourly, h)!
    return !usableHour({ cloud: x.cloudCover, gust: x.gustKph ?? null, rain: x.rainPct ?? null })
  }
}

export const nightTarget = (t: Pick<SavedTarget, 'uid' | 'id' | 'ra' | 'dec' | 'mosaic' | 'shots'>, s: Pick<PlanSettings, 'gapSec'>): NightTarget => ({
  uid: t.uid,
  id: t.id,
  ra: t.ra,
  dec: t.dec,
  wantHours: wantHours(t, s),
  narrow: t.shots.length > 0 && t.shots.every((x) => isLine(x.filter)),
  ...(solarSunLimit(t.id) != null ? { capHours: SOLAR_HOURS } : {}),
})

export interface NightAround {
  window: NightWindow
  obs: Observer
  horizon?: Horizon | null
  /** from cloudyFrom(); used while the visitor lets the plan follow the forecast */
  cloudy: ((t: Date) => boolean) | null
  /** photos on a mount that has to flip at the meridian */
  flips: boolean
  /** sky overhead without the Moon, mag per square arcsecond */
  sqm: number
}

export const planList = (targets: readonly SavedTarget[], s: PlanSettings, n: NightAround): NightTimeline =>
  planNight(targets.map((t) => nightTarget(t, s)), n.window, n.obs, { ...s, horizon: n.horizon, cloudy: s.clouds ? n.cloudy : null, flips: n.flips, sqm: n.sqm })

/** The time the night has for this target with the rest of the list around it, planned photos of its own aside. */
export function roomTonight(t: SavedTarget, list: readonly SavedTarget[], s: PlanSettings, n: NightAround): { sec: number; why: NoTime | null } {
  const mine = { ...t, shots: [] }
  const all = list.some((x) => x.uid === t.uid) ? list.map((x) => (x.uid === t.uid ? mine : x)) : [...list, mine]
  const row = planList(all, s, n).rows.find((r) => r.uid === t.uid)
  return row?.start && row.end ? { sec: (row.end.getTime() - row.start.getTime()) / 1000, why: null } : { sec: 0, why: row?.why ?? 'never' }
}
