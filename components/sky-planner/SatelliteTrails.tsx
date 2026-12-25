'use client'
// How likely a satellite trail is in each hour, and which bright satellites really cross the frame.
import { useEffect, useMemo, useState } from 'react'
import type { Observer } from 'astronomy-engine'
import shellData from '@/data/astronomy/satellite-shells.json'
import type { NightWindow } from '@/lib/astronomy/ephemeris'
import { fmtAngle } from '@/lib/astronomy/framing'
import { fieldOfView, type OpticsReadout } from '@/lib/astronomy/optics'
import { brightNight } from '@/lib/astronomy/night-companion'
import { brightCrossings, meanWidth, ORBIT_DAYS, parseOrbits, trailChance, trailsByHour, type Crossing, type Shell } from '@/lib/astronomy/satellites'
import { formatDate, formatTime, inText } from '@/lib/astronomy/time'
import type { SkyPlace } from './TelescopeSheet'
import { BrightNight, cap, Choice, Note } from './FeatureSheet'

const SHELLS = shellData.shells as unknown as Shell[]
const SUBS = [60, 180, 300, 600] as const
const per = (n: number) => (n < 0.05 ? 'almost none' : n < 10 ? n.toFixed(1) : String(Math.round(n)))

type Bright = { state: 'loading' } | { state: 'ok'; list: Crossing[] } | { state: 'far' } | { state: 'error' }

export function SatelliteTrails({ place, window: w, obs, optics, tz }: { place: SkyPlace | null; window: NightWindow; obs: Observer; optics: OpticsReadout; tz: string }) {
  const [sub, setSub] = useState<number>(180)
  // Without a telescope there is no frame to cross: use a wide camera lens's view instead.
  const naked = optics.kind === 'naked-eye'
  const own = fieldOfView(optics)
  const frame = useMemo(() => (naked ? { w: 40, h: 27, circular: false } : { w: own.w, h: own.h, circular: own.circular }), [naked, own.w, own.h, own.circular])
  const across = meanWidth(frame)
  const radius = frame.circular ? frame.w / 2 : Math.hypot(frame.w, frame.h) / 2
  const { ra, dec } = place ?? {}
  const from = w.darkStart.getTime()
  const to = w.darkEnd.getTime()
  const hours = useMemo(() => {
    if (ra == null || dec == null) return []
    const times: Date[] = []
    // The middle of each hour of darkness.
    for (let t = Math.floor(from / 3600000) * 3600000; t < to; t += 3600000) times.push(new Date(Math.min(to, Math.max(from, t + 1800000))))
    return trailsByHour(SHELLS, { ra, dec }, times, obs, across)
  }, [ra, dec, from, to, obs, across])

  const key = `${ra}|${dec}|${from}|${radius}`
  const [crossers, setBright] = useState<{ key: string; b: Bright } | null>(null)
  useEffect(() => {
    if (ra == null || dec == null) return
    let stale = false
    const put = (b: Bright) => {
      if (!stale) setBright({ key, b })
    }
    if (Math.abs(from - Date.now()) > ORBIT_DAYS * 86400000) {
      queueMicrotask(() => put({ state: 'far' }))
      return
    }
    fetch('/api/satellites')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((csv) => brightCrossings(parseOrbits(csv), { ra, dec }, new Date(from), new Date(to), obs, radius, 3, () => stale))
      .then((list) => put({ state: 'ok', list }))
      .catch(() => put({ state: 'error' }))
    return () => {
      stale = true
    }
  }, [key, ra, dec, from, to, obs, radius])
  const b: Bright = crossers?.key === key ? crossers.b : { state: 'loading' }

  if (!place) return <p className="text-[13px] text-[var(--sp-text-2)]">Pick a target in the sky or the list first, then come back to see what may cross it.</p>
  const bright = brightNight(w, obs)
  if (bright === 'sun') return <BrightNight kind={bright} night={formatDate(w.darkStart, tz)} />
  const upHours = hours.filter((h) => h.up)
  const max = Math.max(1, ...hours.map((h) => h.perHour))
  const quiet = upHours.length ? upHours.reduce((a, h) => (h.perHour < a.perHour ? h : a)) : null
  const busy = upHours.length ? upHours.reduce((a, h) => (h.perHour > a.perHour ? h : a)) : null
  const inFrame = b.state === 'ok' ? b.list.filter((c) => c.inFrame) : []
  return (
    <div className="space-y-5">
      <p className="text-[14px] text-pretty">
        {!upHours.length ? (
          <>{cap(inText(place.name))} is not up while it is dark on {formatDate(w.darkStart, tz)}.</>
        ) : upHours.every((h) => h.perHour < 0.05) ? (
          <>Hardly any sunlit satellite crosses {inText(place.name)} in the dark on {formatDate(w.darkStart, tz)}: they are in the Earth’s shadow there.</>
        ) : (
          <>
            Quietest for {inText(place.name)} on {formatDate(w.darkStart, tz)}: around <strong className="sp-num">{formatTime(quiet!.t, tz)}</strong>, with {quiet!.perHour < 0.05 ? 'almost no satellites' : `about ${per(quiet!.perHour)} satellites an hour`} through {naked ? 'a wide camera view' : 'your frame'}. Busiest: around <strong className="sp-num">{formatTime(busy!.t, tz)}</strong>.
          </>
        )}
      </p>
      {upHours.length > 0 && (
        <section aria-labelledby="sp-trails-h">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 id="sp-trails-h" className="text-[15px] font-semibold">
              Hour by hour
            </h3>
            <Choice label="Length of one exposure" value={sub} onChange={setSub} options={SUBS.map((s) => [s, `${s / 60} min`] as const)} />
          </div>
          <ul className="space-y-1">
            {hours.map((h) => (
              <li key={h.t.getTime()} className="grid grid-cols-[64px_minmax(0,1fr)_132px] items-center gap-2 text-[12.5px]">
                <span className="sp-num text-[var(--sp-text-2)]">{formatTime(h.t, tz)}</span>
                <span className="h-3 overflow-hidden rounded-[3px] bg-[var(--sp-bg)]" aria-hidden>
                  {h.up && <span className="block h-full rounded-[3px] bg-[var(--sp-accent-hi)]" style={{ width: `${(h.perHour / max) * 100}%` }} />}
                </span>
                <span className="sp-num text-right">{h.up ? `${per(h.perHour)}${h.perHour < 0.05 ? '' : '/h'} · ${Math.round(trailChance(h.perHour, sub) * 100)}%` : <span className="text-[var(--sp-text-3)]">not up</span>}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[12px] text-[var(--sp-text-3)]">Satellites per hour through {naked ? 'a 40° × 27° camera view' : `your ${fmtAngle(frame.w)}${frame.circular ? '' : ` × ${fmtAngle(frame.h)}`} frame`}, and the chance that a {sub / 60}-minute exposure catches at least one.</p>
        </section>
      )}
      {upHours.length > 0 && (
        <section aria-labelledby="sp-bright-h">
          <h3 id="sp-bright-h" className="text-[15px] font-semibold">
            Bright ones near {inText(place.name)}
          </h3>
          {b.state === 'loading' ? (
            <div className="sp-skeleton mt-2 h-12 w-full" aria-busy="true" aria-label="Working out bright satellites" />
          ) : b.state === 'far' ? (
            <p className="mt-1 text-[13px] text-[var(--sp-text-2)]">Orbits can only be followed about {ORBIT_DAYS} days ahead, so come back closer to this night.</p>
          ) : b.state === 'error' ? (
            <p className="mt-1 text-[13px] text-[var(--sp-text-2)]">Today’s orbits can’t be loaded right now. The chances above don’t need them.</p>
          ) : !b.list.length ? (
            <p className="mt-1 text-[13px] text-[var(--sp-text-2)]">None of the roughly 150 brightest satellites comes within {Math.max(3, Math.round(radius))}° while it is sunlit.</p>
          ) : (
            <>
              <p className="mt-1 mb-2 text-[13px] text-[var(--sp-text-2)]">{inFrame.length ? `${inFrame.length} may cross your frame.` : 'None crosses your frame, but these come close.'} Pause a few seconds either side if you want a clean picture.</p>
              <ul className="divide-y divide-[var(--sp-border)] rounded-xl border border-[var(--sp-border)]">
                {b.list.slice(0, 20).map((c) => (
                  <li key={`${c.norad}${c.t.getTime()}`} className="flex justify-between gap-3 px-3 py-2 text-[13px]">
                    <span className="min-w-0">
                      {c.name}
                      <span className="block text-[12px] text-[var(--sp-text-3)]">{c.inFrame ? 'may cross your frame' : `passes ${c.sep.toFixed(1)}° away`}, {c.speed.toFixed(1)}° a second</span>
                    </span>
                    <span className="sp-num shrink-0">{new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(c.t)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      <Note>
        The chances are averages from the orbits of {(Math.round(shellData.count / 100) * 100).toLocaleString('en-US')} low satellites, nearly all Starlink ({formatDate(new Date(`${shellData.date}T12:00Z`), 'UTC')}, {shellData.date.slice(0, 4)}). Many are too faint to see, but show in photos. Stacking several exposures with a rejection setting such as sigma clipping removes trails. Orbits:{' '}
        <a href="https://celestrak.org" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          CelesTrak
        </a>
        .
      </Note>
    </div>
  )
}
