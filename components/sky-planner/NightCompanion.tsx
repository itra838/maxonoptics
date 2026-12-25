'use client'
// The night at a glance for a phone beside the telescope: what is on now, what comes next, and how long until it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { MoonStar, Sun, Sunrise, Telescope, RefreshCw, Camera, Smartphone } from 'lucide-react'
import type { Observer } from 'astronomy-engine'
import type { MoonInfo, NightWindow } from '@/lib/astronomy/ephemeris'
import { brightNight, countdown, nightEvents, whatNow, type NightEventKind, type PlannedSlot } from '@/lib/astronomy/night-companion'
import { formatDate, formatTime } from '@/lib/astronomy/time'
import { BrightNight, Note } from './FeatureSheet'

const ICON: Record<NightEventKind, typeof Sun> = { flats: Camera, dark: MoonStar, target: Telescope, flip: RefreshCw, moon: MoonStar, dawn: Sunrise, sun: Sun }

/** Keeps the screen on while asked to; the browser drops it whenever the page is hidden, so it is asked for again. */
function useWakeLock() {
  const [on, setOn] = useState(false)
  const [failed, setFailed] = useState(false)
  const lock = useRef<WakeLockSentinel | null>(null)
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator
  useEffect(() => {
    if (!on) return
    let stale = false
    const ask = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then(
        (l) => {
          if (stale) void l.release()
          else lock.current = l
        },
        () => {
          if (stale) return
          setOn(false)
          setFailed(true)
        },
      )
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      stale = true
      document.removeEventListener('visibilitychange', ask)
      void lock.current?.release()
      lock.current = null
    }
  }, [on])
  return { on, failed, supported, toggle: () => { setFailed(false); setOn((o) => !o) } }
}

export function NightCompanion({ now, noon, window: w, moon, slots, obs, imaging, telescope = true, tz, hasPlan, listOn }: { now: Date; noon: Date; window: NightWindow; moon: MoonInfo; slots: readonly PlannedSlot[]; obs: Observer; imaging: boolean; telescope?: boolean; tz: string; hasPlan: boolean; listOn: boolean }) {
  const wake = useWakeLock()
  const events = useMemo(() => nightEvents({ noon, window: w, moon, slots, obs, imaging, telescope }), [noon, w, moon, slots, obs, imaging, telescope])
  const { current, next } = whatNow(events, now)
  return (
    <div className="space-y-4">
      <BrightNight kind={brightNight(w, obs)} night={formatDate(w.darkStart, tz)} />
      <div className="rounded-xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel-2)] p-4">
        {current.map((e) => (
          <div key={e.title} className="mb-3">
            <p className="sp-label">Now</p>
            <p className="text-[17px] font-semibold">{e.title}</p>
            <p className="sp-num text-[13px] text-[var(--sp-text-2)]">
              {countdown(e.until!.getTime() - now.getTime())} left, until {formatTime(e.until!, tz)}
            </p>
          </div>
        ))}
        {next ? (
          <>
            <p className="sp-label">Next: {next.title}</p>
            <p className="sp-num text-[34px] leading-tight font-semibold tracking-tight" role="timer">
              {countdown(next.t.getTime() - now.getTime())}
            </p>
            <p className="sp-num text-[13px] text-[var(--sp-text-2)]">at {formatTime(next.t, tz)}</p>
            {next.note && <p className="mt-1 text-[13px] text-pretty text-[var(--sp-text-2)]">{next.note}</p>}
          </>
        ) : (
          <p className="text-[14px]">Nothing more is planned for this night.</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="sp-btn" aria-pressed={wake.on} onClick={wake.toggle} disabled={!wake.supported}>
          <Smartphone className="size-4" aria-hidden />
          {wake.on ? 'Screen stays on' : 'Keep the screen on'}
        </button>
        <span className="text-[12px] text-[var(--sp-text-3)]">{!wake.supported ? 'This browser can’t keep the screen on. Change the screen timeout in your settings.' : wake.failed ? 'The browser refused, often because the battery is low.' : 'Turn the brightness down to keep your night vision.'}</span>
      </div>
      <ol className="divide-y divide-[var(--sp-border)] rounded-xl border border-[var(--sp-border)]">
        {events.map((e, i) => {
          const Icon = ICON[e.kind]
          const past = (e.until ?? e.t) <= now
          return (
            <li key={i} className="flex gap-3 px-3 py-2.5" style={past ? { opacity: 0.55 } : undefined} aria-current={current.includes(e) || e === next ? 'step' : undefined}>
              <Icon className="mt-0.5 size-4 shrink-0 text-[var(--sp-text-3)]" aria-hidden />
              <span className="sp-num w-[86px] shrink-0 text-[13px]">
                {formatTime(e.t, tz)}
                {e.until && <span className="block text-[11.5px] text-[var(--sp-text-3)]">to {formatTime(e.until, tz)}</span>}
              </span>
              <span className="min-w-0 text-[13.5px]">
                {e.title}
                {past && <span className="text-[var(--sp-text-3)]"> (done)</span>}
                {e.note && <span className="block text-[12px] text-pretty text-[var(--sp-text-3)]">{e.note}</span>}
              </span>
            </li>
          )
        })}
      </ol>
      <Note>
        {hasPlan ? 'Targets follow My list, planned for tonight. ' : !listOn ? '' : 'Add targets to My list and they appear here with their times. '}
        This page can’t wake a sleeping phone, so it is no alarm: keep the screen on, or set one in your clock app for anything you can’t miss.
      </Note>
    </div>
  )
}
