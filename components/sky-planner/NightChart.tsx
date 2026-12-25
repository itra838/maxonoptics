'use client'
// One chart for the whole night: a row per target on a shared time axis. The curve is its height,
// the filled part is when to shoot it, and the tick is the meridian crossing. The Moon has the top row.
import { useState } from 'react'
import type { NightTimeline } from '@/lib/astronomy/night-plan'
import { formatTime } from '@/lib/astronomy/time'
import type { SavedTarget } from '@/lib/sky-planner/target-list'
import { useIsPhone } from './use-media'

const H = 44
/** hours the forecast rules out */
const WET = 'repeating-linear-gradient(135deg, rgb(170 182 211 / 0.2) 0 3px, transparent 3px 7px)'
const sky = (s: number) => (s > 0 ? '#22304f' : s > -6 ? '#1a2643' : s > -12 ? '#131d36' : s > -18 ? '#0e1628' : '#090f1e')

export function NightChart({ plan, targets, minAlt, tz, moon }: { plan: NightTimeline; targets: readonly SavedTarget[]; minAlt: number; tz: string; moon: { alt: number[]; illum: number } }) {
  const [hover, setHover] = useState<number | null>(null)
  const phone = useIsPhone()
  const n = plan.times.length
  const t0 = plan.times[0].getTime()
  const span = Math.max(1, plan.times[n - 1].getTime() - t0)
  const pct = (d: Date) => ((d.getTime() - t0) / span) * 100
  const x = (i: number) => (i / Math.max(1, n - 1)) * 1000
  const y = (a: number) => H - (Math.max(0, Math.min(90, a)) / 90) * (H - 3)
  // The sky behind every row: daylight fades to full darkness and back.
  const stops: string[] = []
  plan.sunAlt.forEach((s, i) => {
    const c = sky(s)
    if (i === 0 || c !== sky(plan.sunAlt[i - 1])) {
      if (i) stops.push(`${sky(plan.sunAlt[i - 1])} ${((i / (n - 1)) * 100).toFixed(2)}%`)
      stops.push(`${c} ${((i / (n - 1)) * 100).toFixed(2)}%`)
    }
  })
  stops.push(`${sky(plan.sunAlt[n - 1])} 100%`)
  const background = `linear-gradient(90deg, ${stops.join(', ')})`
  const hours: Date[] = []
  const every = (phone ? 3 : 2) * 3600000
  for (let t = Math.ceil(t0 / 3600000) * 3600000; t <= t0 + span; t += every) if (t - t0 > span * 0.03 && t0 + span - t > span * 0.03) hours.push(new Date(t))
  const name = 'truncate text-[12.5px] sm:w-[150px] sm:shrink-0'
  const order = [...plan.order, ...targets.filter((t) => !plan.order.includes(t.uid)).map((t) => t.uid)]
  const moonUp: [number, number][] = []
  moon.alt.forEach((a, i) => {
    if (a <= 0) return
    const last = moonUp.at(-1)
    if (last && last[1] === i - 1) last[1] = i
    else moonUp.push([i, i])
  })

  const wet: [number, number][] = []
  plan.cloudy.forEach((c, i) => {
    if (!c) return
    const last = wet.at(-1)
    if (last && last[1] === i) last[1] = i + 1
    else wet.push([i, i + 1])
  })

  const track = (body: React.ReactNode, label: string, h = H) => (
    <div className="relative min-w-0 flex-1 overflow-hidden rounded-md border border-[var(--sp-border)]" style={{ height: h, background }} role="img" aria-label={label}>
      {body}
      {wet.map(([a, b]) => <div key={a} className="pointer-events-none absolute inset-y-0" style={{ left: `${(a / (n - 1)) * 100}%`, width: `${(Math.min(b, n - 1) - a) / (n - 1) * 100}%`, background: WET }} />)}
      {hover != null && <div className="pointer-events-none absolute inset-y-0 w-px bg-white/70" style={{ left: `${(hover / Math.max(1, n - 1)) * 100}%` }} />}
    </div>
  )
  return (
    <div
      onPointerMove={(e) => {
        const el = e.currentTarget.querySelector('[data-track] > [role="img"]')
        const r = el?.getBoundingClientRect()
        if (!r) return
        const f = (e.clientX - r.left) / r.width
        setHover(f < -0.02 || f > 1.02 ? null : Math.max(0, Math.min(n - 1, Math.round(f * (n - 1)))))
      }}
      onPointerLeave={() => setHover(null)}
      className="touch-pan-y select-none"
    >
      <p className="sp-num mb-1.5 h-4 text-right text-[12px] text-[var(--sp-text-2)]" aria-hidden>
        {hover != null ? formatTime(plan.times[hover], tz) : ''}
      </p>
      <div className="space-y-2">
        <div className="sm:flex sm:items-center sm:gap-3" data-track>
          <p className={`${name} text-[var(--sp-text-2)]`}>
            Moon <span className="sp-num text-[11.5px] text-[var(--sp-text-3)]">{Math.round(moon.illum * 100)}% lit</span>
          </p>
          {track(
            moonUp.map(([a, b]) => <div key={a} className="absolute inset-y-[5px] rounded-sm" style={{ left: `${(a / (n - 1)) * 100}%`, width: `${((b - a) / (n - 1)) * 100}%`, background: `rgb(214 222 240 / ${(0.18 + moon.illum * 0.5).toFixed(2)})` }} />),
            moonUp.length ? `Moon up ${moonUp.map(([a, b]) => `${formatTime(plan.times[a], tz)} to ${formatTime(plan.times[b], tz)}`).join(' and ')}` : 'Moon below the horizon all night',
            18,
          )}
        </div>
        {order.map((uid) => {
          const t = targets.find((v) => v.uid === uid)
          const r = plan.rows.find((v) => v.uid === uid)
          if (!t || !r) return null
          const line = r.alt.map((a, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(a).toFixed(1)}`).join('')
          const area = `${line}L1000,${H}L0,${H}Z`
          const label = r.start && r.end ? `${t.name}: ${formatTime(r.start, tz)} to ${formatTime(r.end, tz)}${r.flip && r.transit ? `, meridian flip at ${formatTime(r.transit, tz)}` : ''}` : `${t.name}: no time tonight`
          return (
            <div key={uid} className="sm:flex sm:items-center sm:gap-3">
              <div className="max-sm:mb-0.5 max-sm:flex max-sm:items-baseline max-sm:justify-between max-sm:gap-2 sm:w-[150px] sm:shrink-0">
                <p className="truncate text-[12.5px] font-medium">{t.name}</p>
                <p className="sp-num shrink-0 text-[11.5px] text-[var(--sp-text-3)]">{hover != null ? `${Math.round(r.alt[hover])}° high` : r.start && r.end ? `${formatTime(r.start, tz)}–${formatTime(r.end, tz)}` : 'no time tonight'}</p>
              </div>
              {track(
                <>
                  <svg viewBox={`0 0 1000 ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
                    {r.start && r.end && (
                      <>
                        <clipPath id={`sp-night-${uid}`}>
                          <rect x={pct(r.start) * 10} width={(pct(r.end) - pct(r.start)) * 10} y={0} height={H} />
                        </clipPath>
                        <path d={area} fill="#4f86f7" fillOpacity={0.75} clipPath={`url(#sp-night-${uid})`} />
                      </>
                    )}
                    <path d={area} fill="#4f86f7" fillOpacity={0.12} />
                    <path d={line} fill="none" stroke="#8fb2ff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                    <line x1={0} x2={1000} y1={y(minAlt)} y2={y(minAlt)} stroke="#aab6d3" strokeOpacity={0.45} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
                  </svg>
                  {r.flip && r.transit && <div className="absolute inset-y-0 w-[2px] bg-[var(--sp-warn)]" style={{ left: `${pct(r.transit)}%` }} title={`Meridian flip ${formatTime(r.transit, tz)}`} />}
                </>,
                label,
              )}
            </div>
          )
        })}
      </div>
      <div className="sm:pl-[162px]">
        <div className="sp-num relative mt-1 h-4 text-[10.5px] text-[var(--sp-text-3)]">
          {hours.map((h) => (
            <span key={h.getTime()} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${pct(h)}%` }}>
              {formatTime(h, tz).replace(':00', '')}
            </span>
          ))}
        </div>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[var(--sp-text-3)]">
        <li className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-3.5 rounded-[2px] bg-[#4f86f7]" aria-hidden />Its time slot</li>
        <li className="flex items-center gap-1.5"><span className="inline-block w-3.5 border-t-2 border-[#8fb2ff]" aria-hidden />Height, horizon to overhead</li>
        <li className="flex items-center gap-1.5"><span className="inline-block w-3.5 border-t border-dashed border-[#aab6d3]" aria-hidden />{minAlt}° limit</li>
        {wet.length > 0 && <li className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-3.5 rounded-[2px]" style={{ background: WET }} aria-hidden />Clouds, gusts or rain</li>}
        {plan.rows.some((r) => r.flip) && <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-[2px] bg-[var(--sp-warn)]" aria-hidden />Meridian flip</li>}
      </ul>
    </div>
  )
}
