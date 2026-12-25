'use client'
// The satellite tapped on the map: what it is, where it stands, and when it sets or fades in the Earth's shadow.
import { useEffect, useState } from 'react'
import type { Observer } from 'astronomy-engine'
import type { Horizon } from '@/lib/astronomy/horizon'
import { satelliteNow, type SatelliteNow } from '@/lib/astronomy/satellites'
import { compassText } from '@/lib/astronomy/star-hop'
import { formatTime } from '@/lib/astronomy/time'
import { askOrbits } from './use-visitors'

interface Seen {
  key: string
  planned: SatelliteNow | null
  /** the same satellite by the real clock, when that is another moment of the same hour or so */
  live: SatelliteNow | null
}

const where = (s: { alt: number; az: number }) => `${Math.round(s.alt)}° high in the ${compassText(s.az)}`

function sentence(s: SatelliteNow, t: Date, tz: string, horizon: boolean): string {
  const at = formatTime(t, tz)
  if (s.state === 'down') return `At ${at} it is ${horizon && s.alt > 0 ? 'behind your horizon' : 'below the horizon'}.`
  if (s.state === 'shadow') return `At ${at} it is ${where(s)}, but in the Earth’s shadow, so it can’t be seen.`
  const ends = !s.ends
    ? 'It stays in view for hours.'
    : s.ends.how === 'shadow'
      ? `It enters the Earth’s shadow and fades at ${formatTime(s.ends.t, tz)}, ${where(s.ends)}.`
      : `It ${horizon ? 'goes behind your horizon' : 'sets'} in the ${compassText(s.ends.az)} at ${formatTime(s.ends.t, tz)}.`
  return `At ${at} it is ${where(s)}. ${ends}`
}

/** The satellite at the chosen time and, when that is near, right now. */
export function useSatellite(/** "sat:25544" */ id: string, /** the moment the map shows */ time: Date, /** the real clock */ now: Date, obs: Observer, horizon?: Horizon | null) {
  const norad = id.slice(4)
  const t = time.getTime()
  const real = now.getTime()
  const both = Math.abs(real - t) > 60000 && Math.abs(real - t) < 2 * 3600000
  const key = `${id}|${t}|${both ? real : ''}`
  const [seen, setSeen] = useState<Seen | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let stale = false
    askOrbits()
      .then(async (list) => {
        const o = list.find((x) => x.NORAD_CAT_ID === norad)
        const planned = o ? await satelliteNow(o, new Date(t), obs, horizon) : null
        const live = o && both ? await satelliteNow(o, new Date(real), obs, horizon) : null
        if (!stale) setSeen({ key, planned, live })
      })
      .catch(() => {
        if (!stale) setFailed(true)
      })
    return () => {
      stale = true
    }
  }, [key, norad, t, real, both, obs, horizon])
  const s = seen?.key.startsWith(`${id}|`) ? seen.planned : null
  return { s, live: seen?.live ?? null, failed: failed || (!!seen && !s) }
}

export function SatelliteSentences({ s, live, time, now, horizon, tz }: { s: SatelliteNow; live: SatelliteNow | null; time: Date; now: Date; horizon?: Horizon | null; tz: string }) {
  return (
    <>
      <p className="mt-3 text-[13.5px] text-pretty">{sentence(s, time, tz, !!horizon)}</p>
      {live && <p className="mt-1 text-[13px] text-pretty text-[var(--sp-text-2)]">{sentence(live, now, tz, !!horizon).replace(/^At (.+?) it/, 'Right now ($1) it')}</p>}
    </>
  )
}
