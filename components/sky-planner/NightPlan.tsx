'use client'
// "My list": tonight's saved targets on one timeline, the photos planned for each, and everything
// that carries the plan to the telescope: capture programs, paper, calendar and a link.
import { CALIBRATION_TERMS } from '@/lib/sky-planner/explain'
import { Terms } from './Terms'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, BatteryCharging, CalendarPlus, ClipboardCopy, Download, Frame, Link2, Plus, Printer, Trash2, Undo2, X } from 'lucide-react'
import type { Observer } from 'astronomy-engine'
import { bodyAltAz, type NightWindow } from '@/lib/astronomy/ephemeris'
import type { Horizon } from '@/lib/astronomy/horizon'
import { DARK_ENOUGH } from '@/lib/astronomy/night-plan'
import { gearKind } from '@/lib/sky-planner/gear-kind'
import { planList } from '@/lib/sky-planner/plan-list'
import { dateKeyIn, formatDate, formatTime, inText, nightWord } from '@/lib/astronomy/time'
import type { Hardware } from '@/lib/astronomy/types'
import { DEFAULT_STATE, encodeState } from '@/lib/power-check/state'
import { asiairText, calendarFile, ninaCsv, sharpcapCatalogue } from '@/lib/sky-planner/export-plan'
import { fmtBytes, fmtDuration, panelCount, filterName, sessionTotals, targetSession, VIDEO } from '@/lib/sky-planner/session'
import { clearTargets, encodePlanLink, MAX_SHOTS, MAX_TARGETS, moveTarget, newUid, patchSettings, patchTarget, removeTarget, saveTarget, setTargets, type NightPlanDoc, type SavedTarget, type Shots } from '@/lib/sky-planner/target-list'
import { stepAfter } from '@/lib/sky-planner/plan-path'
import { NightChart } from './NightChart'
import { NightPrint } from './NightPrint'
import { Projects } from './Projects'
import { PathBar, PathFooter, usePath } from './PlanPath'
import { useFeature } from '@/lib/sky-planner/features'

const FILTERS = ['None', 'L', 'R', 'G', 'B', 'Hα', 'OIII', 'SII', 'Dual-band']

function NumberField({ label, value, min, max, step = 1, unit, onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (n: number) => void }) {
  // Typing goes through half-finished values, so the text is kept as typed and only good numbers are saved.
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <label className="block min-w-0">
      <span className="sp-label block truncate">{label}</span>
      <span className="mt-1 flex items-center gap-1.5">
        <input
          type="number"
          inputMode="decimal"
          className="sp-input sp-num"
          min={min}
          max={max}
          step={step}
          value={typed ?? String(value)}
          onChange={(e) => {
            setTyped(e.target.value)
            const n = Number(e.target.value)
            if (e.target.value.trim() !== '' && Number.isFinite(n) && n >= min && n <= max) onChange(n)
          }}
          onBlur={() => setTyped(null)}
        />
        {unit && <span className="shrink-0 text-[12px] text-[var(--sp-text-3)]">{unit}</span>}
      </span>
    </label>
  )
}

function ShotsEditor({ target }: { target: SavedTarget }) {
  const video = target.type === 'planet' || target.type === 'moon'
  const set = (i: number, p: Partial<Shots>) => patchTarget(target.uid, { shots: target.shots.map((s, k) => (k === i ? { ...s, ...p } : s)) })
  return (
    <div className="mt-2 space-y-2">
      {target.shots.map((s, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
          <label className="block min-w-0">
            <span className="sp-label block">Filter</span>
            <select className="sp-select mt-1" value={s.filter} onChange={(e) => set(i, { filter: e.target.value })}>
              {[...new Set([...(video ? [VIDEO] : []), ...FILTERS, s.filter])].map((f) => (
                <option key={f} value={f}>{f || 'None'}</option>
              ))}
            </select>
          </label>
          <NumberField label="Seconds" value={s.sec} min={0.001} max={7200} step={0.001} onChange={(sec) => set(i, { sec })} />
          <NumberField label={s.filter === VIDEO ? 'Clips' : 'Photos'} value={s.count} min={1} max={10000} onChange={(n) => set(i, { count: Math.round(n) })} />
          <button type="button" className="sp-btn sp-btn-icon sp-btn-field" aria-label={`Remove the ${s.filter || 'photo'} line`} onClick={() => patchTarget(target.uid, { shots: target.shots.filter((_, k) => k !== i) })}>
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ))}
      {target.shots.length < MAX_SHOTS && (
        <button
          type="button"
          className="sp-btn sp-btn-sm"
          onClick={() => {
            const last = target.shots.at(-1)
            const next = FILTERS.find((f) => !target.shots.some((s) => s.filter === f)) ?? 'L'
            patchTarget(target.uid, { shots: [...target.shots, video && !last ? { filter: VIDEO, sec: 60, count: 5 } : { filter: last ? next : 'None', sec: last?.sec ?? 120, count: last?.count ?? 30 }] })
          }}
        >
          <Plus className="size-3.5" aria-hidden />
          {target.shots.length ? 'Another filter' : video ? 'Plan the videos' : 'Plan the photos'}
        </button>
      )}
    </div>
  )
}

export function NightPlan({
  doc,
  incoming,
  onIncomingDone,
  window: win,
  obs,
  tz,
  place,
  hardware,
  moonIllum,
  lowC,
  horizon,
  cloudy,
  sqm,
  suggestions,
  onAddSuggestions,
  pending,
  onOpen,
  onOpenId,
  onClose,
}: {
  doc: NightPlanDoc
  /** targets from an opened share link, waiting for a yes */
  incoming: SavedTarget[] | null
  onIncomingDone: () => void
  window: NightWindow
  obs: Observer
  tz: string
  place: string
  hardware: Hardware
  moonIllum: number
  /** coldest forecast hour of the night, °C */
  lowC: number | null
  /** the visitor's own horizon */
  horizon?: Horizon | null
  /** the hours the forecast rules out; null when it doesn't reach this night */
  cloudy: ((t: Date) => boolean) | null
  /** sky overhead without the Moon, mag per square arcsecond */
  sqm: number
  /** names of tonight's best, offered while the list is empty */
  suggestions: string[]
  onAddSuggestions: () => void
  /** the target being planned, while it isn't on the list */
  pending: { name: string; onAdd: () => void } | null
  onOpen: (t: SavedTarget) => void
  /** frame a project's target, on the list or not */
  onOpenId: (id: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  const { targets, settings } = doc
  // On the planning path, projects have their own step after the night.
  const path = usePath()
  const canTrack = useFeature('projects') && !path
  const nextStep = path ? stepAfter(path.steps, 'list') : null
  const [tab, setTab] = useState<'night' | 'projects'>('night')
  const projects = canTrack && tab === 'projects' && !incoming
  const gear = useMemo(() => gearKind(hardware), [hardware])
  const plan = useMemo(
    () => planList(targets, settings, { window: win, obs, horizon, cloudy, flips: gear.camera && gear.equatorial, sqm }),
    [targets, settings, win, obs, horizon, cloudy, gear, sqm],
  )
  const word = nightWord(win.darkStart, tz)
  const twilight = win.darkness !== 'astronomical'
  const noDark = Math.min(...plan.sunAlt) > DARK_ENOUGH
  const moon = useMemo(() => ({ alt: plan.times.map((t) => bodyAltAz('Moon', t, obs).alt), illum: moonIllum }), [plan.times, obs, moonIllum])
  const ordered = useMemo(() => {
    if (settings.order === 'mine') return targets
    const by = new Map(targets.map((t) => [t.uid, t]))
    return [...plan.order.map((u) => by.get(u)!), ...targets.filter((t) => !plan.order.includes(t.uid))]
  }, [targets, plan.order, settings.order])
  const rowOf = (t: SavedTarget) => plan.rows.find((r) => r.uid === t.uid)!
  const camera = gear.camera || targets.some((t) => t.frame && !t.frame.circular && t.frame.id !== 'scope')
  /** runs a capture program: a smart telescope has its own app, and eyes need none */
  const capture = camera && !gear.smart
  const totals = useMemo(() => sessionTotals(targets, settings, hardware), [targets, settings, hardware])

  const starts = plan.rows.flatMap((r) => (r.start ? [r.start.getTime()] : []))
  const ends = targets.flatMap((t) => {
    const r = rowOf(t)
    if (!r.start || !r.end) return []
    const need = targetSession(t, settings).totalSec * 1000
    return [need ? Math.min(r.end.getTime(), r.start.getTime() + need) : r.end.getTime()]
  })
  const first = starts.length ? Math.min(...starts) : null
  const last = ends.length ? Math.max(...ends) : null
  const nightHours = first != null && last != null ? Math.max(0.5, Math.min(72, Math.ceil(((last - first) / 3600000 + 1) * 2) / 2)) : null

  const [say, setSay] = useState<{ text: string; copy?: string } | null>(null)
  // What "Clear list" took off, kept while this sheet is open so one press brings it back.
  const [cleared, setCleared] = useState<SavedTarget[]>([])
  const day = dateKeyIn(win.darkStart, tz)
  const download = (name: string, mime: string, text: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: mime }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
  const copy = (text: string, done: string) => {
    const byHand = () => setSay({ text: 'Your browser didn’t allow copying. Select and copy this:', copy: text })
    if (!navigator.clipboard) return byHand()
    void navigator.clipboard.writeText(text).then(() => setSay({ text: done }), byHand)
  }
  const page = () => window.location.origin + window.location.pathname
  const fixed = targets.filter((t) => t.ra != null)
  const framed = fixed.filter((t) => t.frame && !t.frame.circular)
  const moving = targets.length - fixed.length

  return (
    <dialog
      ref={ref}
      aria-labelledby="sp-night-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className={`sp-sheet m-auto ${path ? 'sp-sheet-path' : 'w-[min(940px,calc(100vw-24px))]'} rounded-2xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-0 text-[var(--sp-text)] shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.9)]`}
    >
      <header className="sticky top-0 z-10 border-b border-[var(--sp-border)] bg-[var(--sp-panel)] px-4 py-3 sm:px-5">
        <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="sp-night-title" className="text-[18px] font-semibold tracking-[-0.01em]">My list for {formatDate(win.darkStart, tz)}</h2>
          <p className="text-[12.5px] text-[var(--sp-text-3)]">
            {noDark ? (Math.min(...plan.sunAlt) > 0 ? `It doesn’t get dark ${word}: the Sun stays up` : `It doesn’t get dark ${word}: the Sun is never far below the horizon`) : `${win.darkness === 'astronomical' ? 'Fully dark' : win.darkness === 'twilight-only' ? 'Sun down' : 'Darkest'} ${formatTime(win.darkStart, tz)} to ${formatTime(win.darkEnd, tz)}`} · saved on this device
          </p>
        </div>
        <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="sp-btn sp-btn-icon shrink-0">
          <X className="size-4" aria-hidden />
        </button>
        </div>
        <PathBar current="list" className="mt-2 -mb-1" />
      </header>

      <div className="space-y-5 p-4 sm:p-5">
        {canTrack && !incoming && (
          <div className="sp-seg" role="radiogroup" aria-label="Show">
            <button type="button" role="radio" aria-checked={!projects} onClick={() => setTab('night')}>Tonight</button>
            <button type="button" role="radio" aria-checked={projects} onClick={() => setTab('projects')}>Projects</button>
          </div>
        )}
        {incoming && (
          <section className="rounded-xl border border-[var(--sp-accent)] bg-[var(--sp-accent-soft)] p-3.5" aria-label="Shared list">
            <p className="text-[14px] font-medium">Someone shared {incoming.length === 1 ? 'a target' : `${incoming.length} targets`} with you</p>
            <p className="mt-0.5 text-[13px] text-pretty text-[var(--sp-text-2)]">{incoming.map((t) => t.name).join(', ')}. The times below follow your own place and night.</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                className="sp-btn sp-btn-sm sp-btn-primary"
                onClick={() => {
                  const added = incoming.filter((t) => saveTarget({ ...t, uid: newUid() })).length
                  setSay({ text: added === incoming.length ? 'Added to your list.' : `Added ${added}. Your list is full; remove some to add the rest.` })
                  onIncomingDone()
                }}
              >
                Add to my list
              </button>
              <button type="button" className="sp-btn sp-btn-sm" onClick={onIncomingDone}>Not now</button>
            </div>
          </section>
        )}

        {path && pending && !incoming && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel-2)] px-3.5 py-2.5">
            <p className="text-[13.5px]">{pending.name} isn’t on your list yet.{targets.length >= MAX_TARGETS ? ` The list is full (${MAX_TARGETS} targets): remove one first.` : ''}</p>
            <button type="button" className="sp-btn sp-btn-sm" disabled={targets.length >= MAX_TARGETS} onClick={pending.onAdd}><Plus className="size-3.5" aria-hidden />Add {pending.name}</button>
          </div>
        )}
        {projects ? (
          <Projects targets={targets} today={dateKeyIn(new Date(), tz)} onOpen={onOpenId} />
        ) : targets.length === 0 ? (
          !incoming && (
            <section className="py-6 text-center">
              {cleared.length > 0 ? (
                <>
                  <p className="text-[15px] font-medium" role="status">List cleared: {cleared.length === 1 ? '1 target' : `${cleared.length} targets`} removed</p>
                  <button type="button" autoFocus className="sp-btn my-3" onClick={() => (setTargets(cleared), setCleared([]))}>
                    <Undo2 className="size-4" aria-hidden />
                    Undo
                  </button>
                </>
              ) : (
                <p className="text-[15px] font-medium">Nothing on the list yet</p>
              )}
              <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-pretty text-[var(--sp-text-2)]">
                Pick any object and press “Add to my list”. The list works out the best time for each one, and sends the plan to {capture ? 'your capture program, ' : ''}your calendar or paper.
              </p>
              {suggestions.length > 0 && (
                <>
                  <button type="button" className="sp-btn sp-btn-primary mt-4" onClick={onAddSuggestions}>
                    <Plus className="size-4" aria-hidden />
                    Start with tonight’s best {suggestions.length > 1 ? suggestions.length : ''}
                  </button>
                  <p className="mt-2 text-[12.5px] text-[var(--sp-text-3)]">{suggestions.join(', ')}</p>
                </>
              )}
            </section>
          )
        ) : (
          <>
            <section aria-labelledby="sp-night-when">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <h3 id="sp-night-when" className="text-[14px] font-semibold">{camera ? 'When to shoot what' : 'When to see what'}</h3>
                <div className="flex flex-wrap gap-2">
                  <div className="sp-seg sp-seg-sm" role="radiogroup" aria-label="Order">
                    {(['best', 'mine'] as const).map((o) => (
                      <button key={o} type="button" role="radio" aria-checked={settings.order === o} onClick={() => patchSettings({ order: o })}>
                        {o === 'best' ? 'Best order' : 'My order'}
                      </button>
                    ))}
                  </div>
                  <div className="sp-seg sp-seg-sm" role="radiogroup" aria-label="Lowest altitude">
                    {[20, 30, 40].map((a) => (
                      <button key={a} type="button" role="radio" aria-checked={settings.minAlt === a} onClick={() => patchSettings({ minAlt: a })}>≥{a}°</button>
                    ))}
                  </div>
                </div>
              </div>
              <NightChart plan={plan} targets={targets} minAlt={settings.minAlt} tz={tz} moon={moon} />
              {twilight && !noDark && targets.some((t) => t.ra != null) && <p className="mt-2 text-[12.5px] text-pretty text-[var(--sp-warn)]">The sky never gets fully dark {word}. Bright clusters, double stars, the Moon and planets still work; {camera ? 'photos of ' : ''}faint nebulae and galaxies are better left for a darker month.</p>}
              {cloudy && plan.cloudy.some(Boolean) && (
                <label className="mt-2 flex items-start gap-2 text-[12.5px] text-[var(--sp-text-2)]">
                  <input type="checkbox" className="mt-0.5 size-4 accent-[var(--sp-accent)]" checked={settings.clouds} onChange={(e) => patchSettings({ clouds: e.target.checked })} />
                  <span className="text-pretty">Leave out the hours with clouds, strong gusts or rain{plan.clouds === 'all' ? '. The forecast has no clear gap for your targets, so these times ignore the weather.' : ', striped in the chart. The forecast can change: look again before you set up.'}</span>
                </label>
              )}
            </section>

            <section aria-labelledby="sp-night-targets">
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <h3 id="sp-night-targets" className="text-[14px] font-semibold">{targets.length === 1 ? '1 target' : `${targets.length} targets`}</h3>
              <button type="button" className="sp-btn sp-btn-sm" onClick={() => (setCleared(clearTargets()), setSay(null))}>
                <Trash2 className="size-3.5" aria-hidden />
                Clear list
              </button>
            </div>
            <ol className="space-y-2.5" aria-label="Targets">
              {ordered.map((t, i) => {
                const r = rowOf(t)
                const need = targetSession(t, settings)
                const slot = r.start && r.end ? (r.end.getTime() - r.start.getTime()) / 1000 : 0
                const n = panelCount(t)
                return (
                  <li key={t.uid} className="rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] p-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        {t.id.startsWith('coord:') ? (
                          <input key={t.name} className="sp-input mb-1" aria-label="Name of this point" defaultValue={t.name} maxLength={80} onBlur={(e) => e.target.value.trim() && patchTarget(t.uid, { name: e.target.value.trim() })} />
                        ) : (
                          <p className="text-[15px] font-semibold">{t.name}</p>
                        )}
                        <p className="text-[13px] text-pretty text-[var(--sp-text-2)]">
                          {r.start && r.end ? (
                            <>
                              <span className="sp-num text-[var(--sp-text)]">{formatTime(r.start, tz)} to {formatTime(r.end, tz)}</span>
                              {r.flip && r.transit ? ` · meridian flip ${formatTime(r.transit, tz)}` : r.transit && r.transit > r.start && r.transit < r.end ? ` · highest ${formatTime(r.transit, tz)}` : ''}
                            </>
                          ) : r.why === 'taken' ? (
                            `Up for ${r.upHours.toFixed(1)} h, but the other targets fill that time.`
                          ) : r.why === 'clouds' ? (
                            `The forecast is too bad whenever it is well placed ${word}.`
                          ) : r.why === 'short' && r.peak ? (
                            `It climbs to ${Math.round(r.peak.alt)}° in the dark ${word}, but stays above your ${settings.minAlt}° limit for less than 20 minutes.`
                          ) : r.why === 'low' && r.peak ? (
                            `Only reaches ${Math.min(Math.round(r.peak.alt), settings.minAlt - 1)}° in the dark ${word}, below your ${settings.minAlt}° limit.${r.peak.alt >= 20 ? ` Choose ≥${r.peak.alt >= 30 ? 30 : 20}° above the chart to include it.` : ''}`
                          ) : noDark ? (
                            `It doesn’t get dark enough for this ${word}.`
                          ) : (
                            `${horizon ? 'Hidden by your own horizon' : 'Below the horizon'} while it is dark ${word}.`
                          )}
                        </p>
                        {t.frame && (
                          <p className="text-[12px] text-[var(--sp-text-3)]">
                            {t.frame.label}
                            {t.frame.circular ? '' : ` · camera angle ${t.pa}°`}
                            {t.mosaic ? ` · ${t.mosaic.cols} × ${t.mosaic.rows} mosaic, ${Math.round(t.mosaic.overlap * 100)}% overlap` : ''}
                          </p>
                        )}
                        {t.placedFor && <p className="mt-1 text-[12px] text-[var(--sp-text-3)]">It moves: this position is for {t.placedFor} and is worked out again for every night you plan.</p>}
                        {t.refit && (
                          <p className="mt-1 text-[12px] text-pretty text-[var(--sp-warn)]">
                            {t.refit === 'other-gear'
                              ? 'Saved with gear that isn’t in your setup now.'
                              : t.refit === 'mosaic'
                                ? t.mosaic ? `Saved with other gear. The mosaic now has ${panelCount(t)} panels to cover the same sky.` : 'Saved with other gear. The mosaic doesn’t carry over to this frame.'
                                : 'Saved with other gear. This is your present frame.'}{' '}
                            <button type="button" className="underline underline-offset-2" onClick={() => onOpen(t)}>Check the framing</button>
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {settings.order === 'mine' && targets.length > 1 && (
                          <>
                            <button type="button" className="sp-btn sp-btn-icon" disabled={i === 0} aria-label={`Move ${t.name} up`} onClick={() => moveTarget(t.uid, -1)}><ArrowUp className="size-3.5" aria-hidden /></button>
                            <button type="button" className="sp-btn sp-btn-icon" disabled={i === targets.length - 1} aria-label={`Move ${t.name} down`} onClick={() => moveTarget(t.uid, 1)}><ArrowDown className="size-3.5" aria-hidden /></button>
                          </>
                        )}
                        <button type="button" className="sp-btn sp-btn-icon" aria-label={`Frame ${t.name}`} title="Framing" onClick={() => onOpen(t)}><Frame className="size-3.5" aria-hidden /></button>
                        <button type="button" className="sp-btn sp-btn-icon" aria-label={`Remove ${t.name}`} title="Remove" onClick={() => (removeTarget(t.uid), setCleared([]))}><Trash2 className="size-3.5" aria-hidden /></button>
                      </div>
                    </div>
                    {camera && (!t.frame || !t.frame.circular) && (
                      <>
                        <ShotsEditor target={t} />
                        {need.photos > 0 && (
                          <p className="mt-2 text-[12.5px] text-pretty text-[var(--sp-text-2)]">
                            {need.clips === need.photos ? `${need.clips} video clips, ${fmtDuration(need.lightSec)} of recording` : `${fmtDuration(need.lightSec)} of light in ${need.photos.toLocaleString('en-US')} photos`}{n > 1 ? ` (${n} panels)` : ''}, {fmtDuration(need.totalSec)} with the pauses between them.{' '}
                            {r.start && slot > 0 && (need.totalSec <= slot + 60
                              ? `Done at ${formatTime(new Date(r.start.getTime() + need.totalSec * 1000), tz)}.`
                              : <span className="text-[var(--sp-warn)]">{word === 'tonight' ? 'Tonight' : 'That night'} has room for {fmtDuration(slot)} of it: shoot the rest on another night.</span>)}
                          </p>
                        )}
                      </>
                    )}
                    <label className="mt-2.5 block">
                      <span className="sr-only">Note for {inText(t.name)}</span>
                      <input key={t.note} className="sp-input" defaultValue={t.note} maxLength={500} placeholder="Add a note" onBlur={(e) => e.target.value !== t.note && patchTarget(t.uid, { note: e.target.value })} />
                    </label>
                  </li>
                )
              })}
            </ol>
            </section>

            {camera && (
              <section aria-labelledby="sp-night-session" className="border-t border-[var(--sp-border)] pt-4">
                <h3 id="sp-night-session" className="text-[14px] font-semibold">The whole session</h3>
                {totals.photos > 0 ? (
                  <p className="mt-1 text-[13px] text-pretty text-[var(--sp-text-2)]">
                    {fmtDuration(totals.lightSec)} of light, {fmtDuration(totals.totalSec)} with the pauses and changes of target{last ? `, finished at ${formatTime(new Date(last), tz)}` : ''}.{' '}
                    {targets.some((t) => t.shots.length > 0 && !rowOf(t).start) && 'That counts every target, also those without a time slot. '}
                    {!gear.smart && totals.darkSets.length > 0 && `Darks: ${totals.darkSets.map((d) => `${d.count} × ${d.sec} s`).join(', ')} (${fmtDuration(totals.darkSec)}, telescope covered, same temperature and gain). `}
                    {!gear.smart && totals.flatSets.length > 0 && `Flats: ${totals.flatSets.map((f) => `${f.count} ${filterName(f.filter) || 'without a filter'}`).join(', ')}. `}
                    {totals.bytes != null && totals.photos > totals.clips && `Free disk space needed: about ${fmtBytes(totals.bytes)}, uncompressed${totals.clips ? ', videos not counted' : ''}.`}{gear.smart ? ' Your telescope takes its own darks and stacks by itself.' : ''}
                  </p>
                ) : (
                  <p className="mt-1 text-[13px] text-[var(--sp-text-2)]">Plan the photos of a target above to see the finish time{gear.smart ? ' and' : ', the darks and flats to take, and'} the disk space.</p>
                )}
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <NumberField label="Pause per photo" unit="s" value={settings.gapSec} min={0} max={300} onChange={(gapSec) => patchSettings({ gapSec })} />
                  <NumberField label="Time to change target" unit="min" value={settings.changeoverMin} min={0} max={60} onChange={(changeoverMin) => patchSettings({ changeoverMin })} />
                  {!gear.smart && <NumberField label="Darks per length" value={settings.darks} min={0} max={500} onChange={(n) => patchSettings({ darks: Math.round(n) })} />}
                  {!gear.smart && <NumberField label="Flats per filter" value={settings.flats} min={0} max={500} onChange={(n) => patchSettings({ flats: Math.round(n) })} />}
                </div>
                {!gear.smart && <Terms title="What are darks and flats?" items={CALIBRATION_TERMS} />}
              </section>
            )}

            <section aria-labelledby="sp-night-send" className="border-t border-[var(--sp-border)] pt-4">
              {capture && <><h3 id="sp-night-send" className="text-[14px] font-semibold">Send it to your gear</h3>
              {moving > 0 && <p className="mt-1 text-[12px] text-[var(--sp-text-3)]">What moves, such as the Moon and planets, is left out of the N.I.N.A., ASIAIR and SharpCap files.</p>}
              <ul className="mt-2 divide-y divide-[var(--sp-border)]">
                <Send title="N.I.N.A." text="Targets and mosaic panels with their camera angles. In N.I.N.A., open the Legacy Sequencer and import the file as a target set.">
                  <button type="button" className="sp-btn sp-btn-sm" disabled={!fixed.length} onClick={() => (download(`maxon-list-${day}.csv`, 'text/csv', ninaCsv(ordered)), setSay({ text: 'Downloaded the N.I.N.A. file.' }))}>
                    <Download className="size-3.5" aria-hidden />Download
                  </button>
                </Send>
                <Send title="ASIAIR" text="Copy one target, then paste it as a mosaic in Plan mode on the same phone or tablet.">
                  {framed.length ? framed.map((t) => (
                    <button key={t.uid} type="button" className="sp-btn sp-btn-sm max-w-full" onClick={() => copy(asiairText(t)!, `Copied ${t.name} for ASIAIR.`)}>
                      <ClipboardCopy className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{t.name}</span>
                    </button>
                  )) : <span className="text-[12px] text-[var(--sp-text-3)]">Needs a camera frame</span>}
                </Send>
                <Send title="SharpCap Pro" text="A catalog, so your targets are labeled on the live image. Save it in SharpCap’s AnnotationCatalogs folder (AppData, Roaming, SharpCap).">
                  <button type="button" className="sp-btn sp-btn-sm" disabled={!fixed.length} onClick={() => (download('Maxon list.csv', 'text/csv', sharpcapCatalogue(ordered)), setSay({ text: 'Downloaded the SharpCap catalog.' }))}>
                    <Download className="size-3.5" aria-hidden />Download
                  </button>
                </Send>
                {nightHours != null && (
                  <Send title="Battery" text={`Will your power last? Opens the 12V Power Check set to ${nightHours} hours${lowC != null ? ` and ${Math.round(lowC)} °C` : ''}, with an hour for setting up.`}>
                    <a className="sp-btn sp-btn-sm" href={`/tools/power-check?${encodeState({ ...DEFAULT_STATE, hours: nightHours, ...(lowC != null ? { tempC: Math.max(-30, Math.min(45, Math.round(lowC))) } : {}) })}`}>
                      <BatteryCharging className="size-3.5" aria-hidden />Check
                    </a>
                  </Send>
                )}
              </ul></>}
              <h3 id={capture ? undefined : 'sp-night-send'} className={`${capture ? 'mt-5 ' : ''}text-[14px] font-semibold`}>Take it with you</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="sp-btn sp-btn-sm" onClick={() => window.print()}><Printer className="size-3.5" aria-hidden />Print</button>
                <button
                  type="button"
                  className="sp-btn sp-btn-sm"
                  disabled={!plan.order.length}
                  onClick={() => (download(`maxon-list-${day}.ics`, 'text/calendar', calendarFile(targets.map((t) => ({ target: t, row: rowOf(t) })), page(), new Date())), setSay({ text: 'Open the downloaded file to add the times and reminders to your calendar.' }))}
                >
                  <CalendarPlus className="size-3.5" aria-hidden />Add to calendar
                </button>
                <button type="button" className="sp-btn sp-btn-sm" onClick={() => copy(`${page()}#${encodePlanLink(targets)}`, 'Link copied. It holds your targets and notes, not your location.')}>
                  <Link2 className="size-3.5" aria-hidden />Copy a link
                </button>
              </div>
            </section>
          </>
        )}
        <div role="status" className="text-[12.5px] text-[var(--sp-text-2)] empty:hidden">
          {say && (
            <>
              {say.text}
              {say.copy && <span className="mt-1 block max-h-40 overflow-auto rounded-lg border border-[var(--sp-border)] p-2 font-mono text-[11.5px] break-all whitespace-pre-wrap select-all">{say.copy}</span>}
            </>
          )}
        </div>
      </div>
      {path && nextStep && <PathFooter back={{ label: 'Add another target', onClick: () => path.go('target') }} next={{ label: nextStep.next, onClick: () => path.go(nextStep.id) }} />}
      {path && !nextStep && <PathFooter back={null} next={{ label: 'Add another target', onClick: () => path.go('target') }} />}
      {targets.length > 0 && !projects && <NightPrint plan={plan} items={ordered} tz={tz} place={place} gear={hardware.label} moonIllum={moonIllum} />}
    </dialog>
  )
}

function Send({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium">{title}</p>
        <p className="text-[12.5px] text-pretty text-[var(--sp-text-3)]">{text}</p>
      </div>
      <div className="flex min-w-0 flex-wrap gap-2 sm:max-w-[45%] sm:justify-end">{children}</div>
    </li>
  )
}
