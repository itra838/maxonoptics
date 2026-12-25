'use client'
import { CONDITION_TERMS } from '@/lib/sky-planner/explain'
import { Terms } from './Terms'
import Link from 'next/link'
import { CloudOff, Droplets, Moon as MoonIcon, Sunset } from 'lucide-react'
import type { MoonInfo, NightWindow } from '@/lib/astronomy/ephemeris'
import type { DewRisk } from '@/lib/astronomy/sky-variables'
import { useFeature } from '@/lib/sky-planner/features'
import { goNoGo, LIMITS } from '@/lib/astronomy/go-nogo'
import { formatTime } from '@/lib/astronomy/time'
import type { SkyVariables } from '@/lib/astronomy/types'
import type { SourceStatus } from '@/lib/astronomy/weather'
import type { HourCell } from '@/lib/sky-planner/sky-model'
import { BodyDisk } from './BodyDisk'

/** Tonight's Moon: the photo with its unlit part shaded, waxing lit on the right, inside a thin rim. */
export function MoonGlyph({ illumination, waxing, size = 28 }: { illumination: number; waxing: boolean; size?: number }) {
  const c = size / 2
  return (
    <svg width={size} height={size} viewBox={`${-c} ${-c} ${size} ${size}`} className="shrink-0" aria-hidden>
      <BodyDisk body={{ body: 'Moon', phaseFraction: Math.max(0, Math.min(1, illumination)), brightLimbPa: waxing ? 270 : 90, northPa: 0, ringTilt: null }} r={c - 1} />
      <circle r={c - 0.5} fill="none" stroke="var(--sp-border-strong)" />
    </svg>
  )
}

function Cell({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 px-3 py-3 min-[380px]:px-4">
      <div className="sp-label flex items-center gap-1.5">
        {icon}
        {label}
      </div>
      <div className="mt-1">{children}</div>
    </div>
  )
}

// Poor → good runs from a muted red to green, so "overcast" never looks like "no data" (dashed).
/** Cloud cover at or above this hides essentially everything but the Moon and brightest planets. */
export const TOO_CLOUDY = 80
const tooCloudy = (h: HourCell) => h.cloud != null && h.cloud >= TOO_CLOUDY

/** Consecutive runs of too-cloudy / usable hours, so flagged periods render as one span. */
function cloudRuns(hours: HourCell[]) {
  const runs: { start: number; len: number; flagged: boolean }[] = []
  hours.forEach((h, i) => {
    const flagged = tooCloudy(h)
    const last = runs[runs.length - 1]
    if (last && last.flagged === flagged) last.len++
    else runs.push({ start: i, len: 1, flagged })
  })
  return runs
}

const tone = (good: number) => `color-mix(in oklab, var(--sp-good) ${Math.round(good * 90)}%, color-mix(in srgb, var(--sp-bad) 38%, var(--sp-panel-2)))`

export function ConditionsStrip({
  tz,
  window: w,
  moon,
  variables,
  dew,
  hours,
  sources,
  loading,
  forecastCovered,
  simulated,
  viewingTime,
  onPickHour,
  showHours,
  telescope,
}: {
  tz: string
  window: NightWindow
  moon: MoonInfo
  variables: SkyVariables
  dew: { spread: number | null; risk: DewRisk }
  hours: HourCell[]
  sources: { openMeteo: SourceStatus; sevenTimer: SourceStatus } | null
  loading: boolean
  forecastCovered: boolean
  /** the visitor set the clouds in the sky simulator */
  simulated: boolean
  viewingTime: Date
  onPickHour: (t: Date) => void
  /** the hour-by-hour table, unless the visitor hid it */
  showHours: boolean
  /** looking through a telescope or lens, not by eye */
  telescope: boolean
}) {
  const darkLabel = w.darkness === 'astronomical' ? 'Astronomical dark' : w.darkness === 'nautical' ? 'Nautical dark only' : w.darkness === 'twilight-only' ? 'Twilight all night' : 'No sunset / sunrise'
  const live = sources && sources.openMeteo === 'live' && sources.sevenTimer === 'live'
  // The cloud value beyond the forecast is only a stand-in, so it is not shown as one.
  const beyond = !!sources && sources.openMeteo === 'live' && !forecastCovered && !simulated
  const vt = viewingTime.getTime()
  // Only a live forecast may say go: the stand-in values are always fair weather.
  const showGo = useFeature('gusts-rain')
  const call = sources?.openMeteo === 'live' && w.darkness !== 'polar' ? goNoGo(hours, { start: w.darkStart, end: w.darkEnd }, (d) => formatTime(d, tz), telescope) : null
  return (
    <section aria-label="Tonight’s conditions" data-tour="conditions" className={`sp-panel grid grid-cols-[minmax(0,1fr)] overflow-hidden ${showHours ? 'xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]' : ''}`}>
      <div>
      <div className="grid grid-cols-2 divide-[var(--sp-border)] sm:grid-cols-4 sm:divide-x">
        <Cell icon={<Sunset className="size-3.5" aria-hidden />} label={darkLabel}>
          <div className="sp-num text-[14px] font-medium whitespace-nowrap min-[380px]:text-[15px]">
            {formatTime(w.darkStart, tz)}–{formatTime(w.darkEnd, tz)}
          </div>
          <div className="sp-num text-[12px] text-[var(--sp-text-3)]">
            <span className="whitespace-nowrap">Sun {formatTime(w.sunset, tz)} →</span> <span className="whitespace-nowrap">{formatTime(w.sunrise, tz)}</span>
          </div>
        </Cell>
        <Cell icon={<MoonIcon className="size-3.5" aria-hidden />} label="Moon">
          <div className="flex items-center gap-2.5">
            <MoonGlyph illumination={moon.illumination} waxing={moon.waxing} size={26} />
            <div className="min-w-0">
              <div className="sp-num text-[15px] font-medium">{Math.round(moon.illumination * 100)}%</div>
              <div className="truncate text-[12px] text-[var(--sp-text-3)]">{moon.phaseName}</div>
            </div>
          </div>
        </Cell>
        <Cell icon={<span className="size-1.5 rounded-full" style={{ background: live && forecastCovered ? 'var(--sp-good)' : 'var(--sp-warn)' }} />} label={loading ? 'Loading forecast' : simulated ? 'Simulated' : beyond ? 'No forecast yet' : `${live ? 'Forecast' : 'Estimate'}, ${formatTime(viewingTime, tz)}`}>
          {loading ? (
            <div className="sp-skeleton h-9 w-full" />
          ) : beyond ? (
            <div className="text-[13px] text-pretty text-[var(--sp-text-3)] sm:whitespace-normal">Clouds: 7 days ahead</div>
          ) : (
            <>
              <div className="sp-num text-[15px] font-medium">Clouds {Math.round(((variables.cloudinessLevel - 1) / 9) * 100)}%</div>
              <div className="sp-num text-[12px] text-[var(--sp-text-3)]">
                <span className="whitespace-nowrap">Seeing {variables.seeingLevel.toFixed(0)}/10</span> <span className="whitespace-nowrap">Transp. {variables.transparencyLevel.toFixed(0)}/10</span>
              </div>
            </>
          )}
        </Cell>
        <Cell icon={<Droplets className="size-3.5" aria-hidden />} label="Dew">
          {dew.spread == null ? (
            <div className="text-[13px] text-[var(--sp-text-3)]">{forecastCovered ? '—' : 'No forecast yet'}</div>
          ) : (
            <>
              <div className="sp-num text-[15px] font-medium" style={{ color: dew.risk === 'high' ? 'var(--sp-warn)' : undefined }}>
                {dew.risk === 'high' ? 'Dew likely' : dew.risk === 'watch' ? 'Watch for dew' : 'Dew unlikely'}
              </div>
              <div className="text-[12px]" style={{ color: dew.risk === 'high' ? 'var(--sp-warn)' : 'var(--sp-text-3)' }}>
                {dew.risk === 'high' ? 'Heat your optics: ' : ''}{Math.max(0, dew.spread * 1.8).toFixed(0)} °F above dew point
              </div>
            </>
          )}
        </Cell>
      </div>
      <Terms title="What do these mean?" items={CONDITION_TERMS} className="px-4 pb-3" />
      </div>

      {showHours && <div className="border-t border-[var(--sp-border)] px-4 py-3 xl:border-t-0 xl:border-l">
        <div className="sp-label mb-1.5 flex items-center justify-between">
          <span>Hour by hour</span>
          <span className="flex items-center gap-1.5">
            {hours.some(tooCloudy) && (
              <span className="mr-2 flex items-center gap-1 text-[var(--sp-warn)]">
                <CloudOff className="size-3" aria-hidden />
                Too cloudy
              </span>
            )}
            Poor
            <span className="inline-block h-1.5 w-10 rounded-full" style={{ background: `linear-gradient(90deg, ${tone(0)}, ${tone(1)})` }} />
            Good
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="sp-num w-full table-fixed border-separate sm:min-w-[420px] sm:table-auto border-spacing-[2px] text-[10px]">
            <thead>
              <tr>
                <th className="w-[50px] sm:w-[66px]" />
                {hours.map((h, i) => (
                  <th key={h.t.getTime()} scope="col" className="p-0 font-normal whitespace-nowrap text-[var(--sp-text-3)] sm:p-px">
                    {/* Phones fit the whole night, so only every third hour has room for its label. */}
                    <span className={i % 3 === 1 && i < hours.length - 1 ? '-mx-4 inline-block sm:mx-0' : 'sr-only sm:not-sr-only'}>{formatTime(h.t, tz).replace(':00', '').replace(' ', '')}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {hours.some(tooCloudy) && (
                <tr>
                  <th scope="row" className="p-0">
                    <span className="sr-only">Too cloudy to observe</span>
                  </th>
                  {cloudRuns(hours).map((r) =>
                    r.flagged ? (
                      <td key={r.start} colSpan={r.len} className="p-0">
                        <div
                          title={`${TOO_CLOUDY}%+ cloud cover: too cloudy to see anything`}
                          className="flex h-[15px] items-center justify-center gap-1 overflow-hidden rounded-[3px] border border-[color-mix(in_srgb,var(--sp-warn)_45%,transparent)] bg-[color-mix(in_srgb,var(--sp-warn)_12%,transparent)] text-[9.5px] font-medium whitespace-nowrap text-[var(--sp-warn)]"
                        >
                          <CloudOff className="size-2.5 shrink-0" aria-hidden />
                          <span className={r.len >= 6 ? undefined : r.len >= 3 ? 'sr-only sm:not-sr-only' : 'sr-only'}>Too cloudy</span>
                        </div>
                      </td>
                    ) : (
                      <td key={r.start} colSpan={r.len} />
                    ),
                  )}
                </tr>
              )}
              {(
                [
                  ['Clear', (h: HourCell) => (h.cloud == null ? null : 1 - h.cloud / 100), (h: HourCell) => (h.cloud == null ? '' : `${Math.round(h.cloud)}% cloud`)],
                  ['Seeing', (h: HourCell) => (h.seeing == null ? null : h.seeing / 10), (h: HourCell) => (h.seeing == null ? '' : `seeing ${h.seeing}/10`)],
                  ['Transp.', (h: HourCell) => (h.transparency == null ? null : h.transparency / 10), (h: HourCell) => (h.transparency == null ? '' : `transparency ${h.transparency}/10`)],
                  ['Gusts', (h: HourCell) => (h.gust == null ? null : Math.max(0, 1 - h.gust / (LIMITS.gustKph * 1.5))), (h: HourCell) => (h.gust == null ? '' : `gusts to ${Math.round(h.gust / 1.609344)} mph`)],
                  ['Rain', (h: HourCell) => (h.rain == null ? null : Math.max(0, 1 - h.rain / (LIMITS.rainPct * 2))), (h: HourCell) => (h.rain == null ? '' : `${Math.round(h.rain)}% chance of rain`)],
                ] as const
              ).filter(([label, val]) => (label !== 'Gusts' && label !== 'Rain') || (showGo && hours.some((h) => val(h) != null))).map(([label, val, desc]) => (
                <tr key={label}>
                  <th scope="row" className="pr-1 text-left font-normal text-[var(--sp-text-2)]">
                    {label}
                  </th>
                  {hours.map((h) => {
                    const v = val(h)
                    const current = Math.abs(h.t.getTime() - vt) < 1800000
                    return (
                      <td key={h.t.getTime()} className="p-0">
                        <button
                          type="button"
                          onClick={() => onPickHour(h.t)}
                          title={desc(h) ? `${formatTime(h.t, tz)}: ${desc(h)}` : undefined}
                          aria-label={`${formatTime(h.t, tz)}: ${desc(h) || 'no data'}${tooCloudy(h) ? ', too cloudy to observe' : ''}`}
                          className="block h-4 w-full rounded-[3px] pointer-coarse:h-[22px] transition-[outline-color] duration-150"
                          style={{
                            background: v == null ? 'repeating-linear-gradient(135deg, var(--sp-panel-2) 0 3px, transparent 3px 6px)' : tone(v),
                            outline: current ? '1.5px solid var(--sp-text)' : '1.5px solid transparent',
                            outlineOffset: 0,
                            opacity: 1,
                          }}
                        />
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Link href="/tools/weather-scorecard" className="mt-1.5 inline-flex min-h-6 items-center text-[12px] text-[var(--sp-text-3)] underline underline-offset-2 hover:text-[var(--sp-text)] pointer-coarse:min-h-9">Was the last forecast right? Score it</Link>
      </div>}
      {showGo && !loading && (
        <p className={`flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 border-t border-[var(--sp-border)] px-4 py-2.5 text-[13px] ${showHours ? 'xl:col-span-2' : ''}`} data-tour="go">
          {call ? (
            <>
              <strong className="text-[14px] font-semibold" style={{ color: call.verdict === 'go' ? 'var(--sp-good)' : call.verdict === 'maybe' ? 'var(--sp-warn)' : 'var(--sp-bad)' }}>
                {call.headline}
              </strong>
              <span className="min-w-0 text-pretty text-[var(--sp-text-2)]">{call.detail}</span>
            </>
          ) : (
            <span className="text-[var(--sp-text-3)]">{w.darkness === 'polar' ? 'The Sun doesn’t set on this night, so there is no dark sky to go out for.' : sources?.openMeteo === 'live' ? 'This night is beyond the forecast, so there is no go or no-go yet.' : 'No live forecast right now, so there is no go or no-go for tonight.'}</span>
          )}
        </p>
      )}
    </section>
  )
}
