// Weather scorecard: what would win back the hours this record shows were lost.
import type { Hardware } from '@/lib/astronomy/types'
import type { LostTo, Session } from '@/lib/scorecard/engine'
import type { StoreItem } from '@/lib/store/item'
import { pickOf, type Suggestion } from './core'
import { dewHelp } from './sky'

/** Once is bad luck. Twice is worth doing something about. */
const PATTERN = 2
const lostTo = (sessions: Session[], id: LostTo) => sessions.filter((s) => s.usedHours !== null && s.usedHours < s.end - s.start && s.lost.includes(id))

/** True when dew keeps costing time. Until then the store is not even loaded. */
export const weatherNeedsStore = (sessions: Session[], hardware: Hardware | null) => hardware !== null && hardware.mode !== 'naked-eye' && lostTo(sessions, 'dew').length >= PATTERN

export function suggestWeather(sessions: Session[], hardware: Hardware | null, items: StoreItem[]): Suggestion[] {
  const out = sessions.filter((s) => s.usedHours !== null).length
  const times = (id: LostTo) => {
    const nights = lostTo(sessions, id).length
    return nights >= PATTERN ? `cut short ${nights} of your ${out} nights out` : null
  }
  const list: Suggestion[] = []
  const dew = times('dew')
  if (dew) {
    const help = hardware && hardware.mode !== 'naked-eye' ? dewHelp(hardware, items) : null
    const o = help?.offer
    list.push(o ? {
      id: 'weather-dew', kind: 'add', picks: [pickOf(o)], title: 'Stop losing nights to dew', free: help.text,
      why: `Dew ${dew}. ${help.shield ? 'A shield slows it down for hours and needs no power.' : 'A heater strap keeps the front glass just warm enough. It runs on 12 V.'} This size suits the ${Math.round(hardware!.apertureMm)} mm telescope you set in Sky Explorer.`,
    } : {
      id: 'weather-dew', kind: 'tip', picks: [], title: 'Stop losing nights to dew',
      why: `Dew ${dew}. ${help?.text ?? 'Extend the dew shield fully, or make one from a foam camping mat, and cap the telescope between targets.'}`,
    })
  }
  const wind = times('wind')
  if (wind) list.push({
    id: 'weather-wind', kind: 'tip', picks: [], title: 'Get out of the wind',
    why: `Wind ${wind}. Keep the tripod legs short, take off a long dew shield, and set up behind a car, fence or hedge. Shorter exposures lose less to each gust.`,
  })
  const power = times('power')
  if (power) list.push({
    id: 'weather-power', kind: 'tip', picks: [], title: 'Find out where the power goes',
    why: `Power ran out and ${power}. The 12V tool shows what your battery really holds in the cold, and what to turn down first.`,
  })
  const seeing = times('seeing')
  if (seeing) list.push({
    id: 'weather-seeing', kind: 'tip', picks: [], title: 'When the stars are blurry',
    why: `Blurry stars ${seeing}. Set the telescope outside an hour early, keep it over grass and away from warm roofs, and keep a list of large, faint targets for such nights. They need less sharpness than planets.`,
  })
  return list.slice(0, 3)
}
