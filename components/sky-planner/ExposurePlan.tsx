'use client'
// "How long to expose": the length of each photo, the camera setting, and the hours and nights the
// target needs, from the visitor's telescope, camera, sky and tonight's Moon.
import { FILTER_TERMS } from '@/lib/sky-planner/explain'
import { Terms } from './Terms'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useCatalogue } from '@/components/store/client'
import { Suggestions } from '@/components/suite/Suggestions'
import { coreShots, glows, isLine, nightsFor, PRACTICAL_HOURS, photoTime, targetGlow, typicalCamera, type Goal } from '@/lib/astronomy/exposure'
import { sharplessClass } from '@/lib/astronomy/openngc'
import type { NoTime } from '@/lib/astronomy/night-plan'
import type { PlanSubject } from '@/lib/astronomy/plan-subject'
import type { NightSummary } from '@/lib/astronomy/session-plan'
import type { Hardware } from '@/lib/astronomy/types'
import { useCameras } from '@/lib/photo-check/cameras'
import { deviceStore } from '@/lib/sky-planner/device-store'
import { fmtDuration } from '@/lib/sky-planner/session'
import type { Shots } from '@/lib/sky-planner/target-list'
import type { Suggestion } from '@/lib/suggest/core'
import { usePath } from './PlanPath'
import { filterHelp, type SkyInput } from '@/lib/suggest/sky'

interface Prefs {
  longest: number
  goal: Goal
  nm: number
  camera: string
  mono: boolean
}
const LENGTHS = [15, 30, 60, 120, 180, 300, 600]
const WIDTHS = [3, 4, 5, 6, 7, 12]
const prefs = deviceStore<Prefs>(
  'maxon.skyPlanner.exposure.v1',
  (raw) => {
    const r = (raw ?? {}) as Partial<Prefs>
    return {
      longest: LENGTHS.includes(r.longest as number) ? r.longest! : 300,
      goal: r.goal === 'first' || r.goal === 'deep' ? r.goal : 'good',
      nm: WIDTHS.includes(r.nm as number) ? r.nm! : 7,
      camera: typeof r.camera === 'string' ? r.camera.slice(0, 60) : '',
      mono: r.mono === true,
    }
  },
  { longest: 300, goal: 'good', nm: 7, camera: '', mono: false },
)

const GOALS: [Goal, string][] = [['first', 'First look'], ['good', 'Good photo'], ['deep', 'Faint detail']]
const fmtHours = (h: number) => (h < 1 ? 'half an hour' : h === 1 ? 'an hour' : `${h} h`)
const shotText = (s: Shots) => `${s.count} × ${fmtLength(s.sec)}${s.filter === 'None' ? '' : ` ${s.filter}`}`
const NO_ROOM: Record<NoTime | 'bright', string> = {
  bright: 'The sky doesn’t get dark enough for it on this night.',
  clouds: 'The forecast is too bad whenever it is well placed on this night.',
  taken: 'The other targets on your list fill this night.',
  short: 'It is high enough for less than 20 minutes on this night.',
  low: 'It doesn’t climb high enough in the dark on this night.',
  never: 'It isn’t up in the dark on this night.',
}
const fmtLength = (s: number) => (s >= 120 && s % 60 === 0 ? `${s / 60} min` : `${s} s`)

export function ExposurePlan({
  subject,
  hardware,
  sky,
  darkSky,
  moonUp,
  nights,
  panels,
  planned,
  room,
  gapSec,
  wet = false,
  gear,
  onShots,
  onAdvice,
  onProject,
}: {
  subject: PlanSubject
  hardware: Hardware
  /** brightness of the sky behind the target in its best hours tonight, mag per square arcsecond */
  sky: number
  /** brightness overhead without the Moon */
  darkSky: number
  moonUp: boolean
  nights: NightSummary[] | null
  /** panels of the mosaic, 1 without */
  panels: number
  /** photos already planned on the visitor's list */
  planned: Shots[]
  /** the time tonight has for it, beside the rest of the list */
  room: { sec: number; why: NoTime | 'bright' | null }
  /** seconds lost after every photo */
  gapSec: number
  /** the forecast rules the whole night out */
  wet?: boolean
  gear: Omit<SkyInput, 'target'>
  /** what the button to the next step takes along; null when there is nothing to plan tonight */
  onAdvice: (shots: Shots[] | null) => void
  /** put these photos on the visitor's list */
  onShots: (shots: Shots[]) => boolean
  onProject: (goal: { filter: string; hours: number }) => boolean
}) {
  const p = prefs.use()
  const path = usePath()
  const set = (x: Partial<Prefs>) => prefs.set({ ...p, ...x })
  const tests = useCameras()
  const items = useCatalogue(true)
  const smart = hardware.telescopeId?.startsWith('smart') ?? false
  const custom = !hardware.cameraId
  const typical = useMemo(() => typicalCamera(hardware, p.mono), [hardware, p.mono])
  const mine = tests.filter((t) => t.camera === p.camera)
  const modes = mine.length ? mine.map((t) => ({ label: t.gain == null ? 'the setting you tested' : `gain or ISO ${t.gain}`, readNoiseE: t.readNoiseE, fullWellE: t.fullWellE })) : typical.modes
  const choices = typical.mono ? ['L', 'R', 'G', 'B', 'Hα', 'OIII', 'SII', 'None'] : ['None', 'Dual-band', 'Hα', 'OIII', 'SII']
  const [filter, setFilter] = useState(() => (planned[0] && choices.includes(planned[0].filter) ? planned[0].filter : choices[0]))
  const [said, setSaid] = useState<string | null>(null)

  const mag = subject.mag
  const size: [number, number] | null = subject.shape ? [subject.shape.maj * 60, subject.shape.min * 60] : Math.max(...subject.extent) > 0 ? [subject.extent[0] * 60, subject.extent[1] * 60] : null
  const glow = targetGlow(subject.type, mag, size, sharplessClass(subject.id), subject.id)
  const longest = smart ? Math.min(60, p.longest) : p.longest
  const work = (f: string) =>
    photoTime({ target: { id: subject.id, type: subject.type, mag, size, sharpless: sharplessClass(subject.id) }, hardware, camera: typical, modes, filter: f, nm: p.nm, sky, darkSky, longest, goal: p.goal, panels })
  const { light, photo, hours, never } = work(filter)
  const line = isLine(filter)
  // The hours are worked out for a sky without the Moon. A line filter still gets about half as far in moonlight.
  const per = nights?.map((n) => n.moonFreeHours + (line ? (n.darkHours - n.moonFreeHours) / 2 : 0)) ?? []
  const count = hours != null ? nightsFor(hours, per) : null
  // A glowing nebula without a filter: what the usual filter would change, in this visitor's own hours.
  const other = glows(subject.type) && !line && glow ? (typical.mono ? 'Hα' : 'Dual-band') : null
  const alt = other ? work(other).hours : null
  const wrong = line && !!subject.type && !glows(subject.type)
  // Hundreds of hours are no plan, so past this the page says what to change instead.
  const tooLong = (h: number | null) => h != null && h / panels > PRACTICAL_HOURS
  const instead = `instead of ${never ? `more than ${PRACTICAL_HOURS * panels} h` : fmtHours(hours ?? 0)}`
  const saves = hours != null && alt != null && hours >= 3 && alt <= hours / 2 && !tooLong(alt)
  const plain = typical.mono ? 'L' : 'None'
  const help = useMemo<Suggestion[]>(() => {
    if (!saves || !items) return []
    const s = filterHelp({ ...gear, hardware, target: { name: subject.name, type: subject.type ?? 'nebula', sizeArcmin: size ?? [0, 0] } }, items)
    return s?.picks.length ? [{ ...s, why: `For the same picture you need about ${fmtHours(alt!)} ${instead}. ${s.why}` }] : []
    // eslint-disable-next-line react-hooks/exhaustive-deps -- size is made anew each time from subject
  }, [saves, items, gear, hardware, subject, alt, instead])

  // Photos that fit tonight: no more than it needs, inside its own time slot, pauses and panels counted in.
  const fitting = (sec: number, seconds: number) => Math.max(1, Math.floor(seconds / ((sec + gapSec) * panels)))
  const line1 = (f: string, sec: number, needH: number | null, seconds: number): Shots => ({ filter: f, sec, count: Math.min(fitting(sec, seconds), needH == null ? Infinity : Math.max(1, Math.ceil((needH * 3600) / sec / panels))) })
  const core = coreShots(subject.id, photo.sec)
  const coreLine: Shots[] = core && !line ? [{ filter, sec: core.sec, count: core.count }] : []
  const coreSec = coreLine.reduce((a, c) => a + c.count * (c.sec + gapSec) * panels, 0)
  const canPlan = room.sec > 0 && !wrong
  const shots = line1(filter, photo.sec, hours ?? 2, Math.max(600, room.sec - coreSec))
  const mainPlan = [shots, ...coreLine]
  // A mono camera needs all four for a color picture: half of the time in L, the rest split.
  const color = typical.mono && filter === 'L' && !glows(subject.type)
  const rgb = color ? (['R', 'G', 'B'] as const).map((f) => ({ f, ...work(f) })) : []
  const lrgb = color ? [line1('L', photo.sec, hours ?? 2, room.sec / 2), ...rgb.map((x) => line1(x.f, x.photo.sec, x.hours ?? 1, room.sec / 6))] : []
  const advice = !canPlan ? null : color ? lrgb : mainPlan
  const adviceKey = JSON.stringify(advice)
  useEffect(() => {
    onAdvice(JSON.parse(adviceKey) as Shots[] | null)
    return () => onAdvice(null)
  }, [adviceKey, onAdvice])
  const put = (list: Shots[]) => {
    const mine = new Set(list.map((x) => x.filter))
    setSaid(onShots([...planned.filter((x) => !mine.has(x.filter)), ...list]) ? `On your list for this night: ${list.map(shotText).join(', ')}.` : 'Your list is full. Remove a target to add this one.')
  }

  return (
    <section aria-labelledby="sp-expose" className="border-t border-[var(--sp-border)] p-4 sm:p-5">
      <h3 id="sp-expose" className="text-[14px] font-semibold">How long to expose</h3>
      <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="block min-w-0">
          <span className="sp-label">Filter</span>
          <select className="sp-select mt-1" value={filter} onChange={(e) => { setFilter(e.target.value); setSaid(null) }}>
            {choices.map((f) => <option key={f} value={f}>{f === 'None' ? 'No filter' : f}</option>)}
          </select>
        </label>
        {line && (
          <label className="block min-w-0">
            <span className="sp-label">Filter width</span>
            <select className="sp-select mt-1" value={p.nm} onChange={(e) => set({ nm: Number(e.target.value) })}>
              {WIDTHS.map((w) => <option key={w} value={w}>{w} nm</option>)}
            </select>
          </label>
        )}
        <label className="block min-w-0">
          <span className="sp-label">{smart ? 'Longest in the app' : 'Longest with round stars'}</span>
          <select className="sp-select mt-1" value={longest} onChange={(e) => set({ longest: Number(e.target.value) })}>
            {LENGTHS.filter((l) => !smart || l <= 60).map((l) => <option key={l} value={l}>{fmtLength(l)}</option>)}
          </select>
        </label>
        {tests.length > 0 && (
          <label className="block min-w-0">
            <span className="sp-label">Camera values</span>
            <select className="sp-select mt-1" value={mine.length ? p.camera : ''} onChange={(e) => set({ camera: e.target.value })}>
              <option value="">Typical for its kind</option>
              {[...new Set(tests.map((t) => t.camera))].map((c) => <option key={c} value={c}>{c}, your test</option>)}
            </select>
          </label>
        )}
        {custom && (
          <label className="block min-w-0">
            <span className="sp-label">Camera type</span>
            <select className="sp-select mt-1" value={p.mono ? 'mono' : 'color'} onChange={(e) => { set({ mono: e.target.value === 'mono' }); setFilter(e.target.value === 'mono' ? 'L' : 'None') }}>
              <option value="color">Color</option>
              <option value="mono">Mono</option>
            </select>
          </label>
        )}
      </div>

      <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-3">
        <div>
          <dt className="text-[12.5px] text-[var(--sp-text-3)]">Each photo</dt>
          <dd className="sp-num mt-0.5 text-[22px] font-semibold">{fmtLength(photo.sec)}</dd>
          <dd className="mt-0.5 text-[12.5px] text-pretty text-[var(--sp-text-2)]">
            {photo.short
              ? `${fmtLength(Math.round(photo.ideal / (photo.ideal > 90 ? 60 : 5)) * (photo.ideal > 90 ? 60 : 5))} would be ideal. At ${fmtLength(photo.sec)} the camera adds ${Math.round(photo.extra * 100)}% noise, so plan more hours.`
              : 'Long enough to drown the camera’s own noise in skyglow. Longer photos gain almost nothing and clip more stars.'}
          </dd>
        </div>
        <div>
          <dt className="text-[12.5px] text-[var(--sp-text-3)]">Camera setting</dt>
          <dd className="mt-0.5 text-[22px] font-semibold first-letter:uppercase">{photo.mode.label}</dd>
          <dd className="mt-0.5 text-[12.5px] text-pretty text-[var(--sp-text-2)]">
            {photo.why === 'only'
              ? smart ? 'Your telescope picks this itself.' : <>We only know one setting for this camera. {custom ? 'These are middle-of-the-road values.' : ''}</>
              : photo.why === 'stars'
                ? 'Of the settings that suit this length, it keeps color in the brightest stars longest.'
                : 'It has the lowest read noise, which counts most when little light comes in.'}
          </dd>
        </div>
        <div>
          <dt className="text-[12.5px] text-[var(--sp-text-3)]">{panels > 1 ? `In total, all ${panels} panels` : 'In total'}{typical.mono && filter !== 'None' ? `, for ${filter}` : ''}</dt>
          {wrong ? (
            <>
              <dd className="mt-0.5 text-[22px] font-semibold">Wrong filter</dd>
              <dd className="mt-0.5 text-[12.5px] text-pretty text-[var(--sp-text-2)]">
                This target shines in all colors, and {filter === 'Dual-band' ? 'a dual-band' : `an ${filter}`} filter blocks most of them.{' '}
                <button type="button" className="underline underline-offset-2 pointer-coarse:py-2" onClick={() => { setFilter(plain); setSaid(null) }}>{plain === 'L' ? 'Use L' : 'Use no filter'}</button>
              </dd>
            </>
          ) : never ? (
            <>
              <dd className="mt-0.5 text-[22px] font-semibold">Too long here</dd>
              <dd className="mt-0.5 text-[12.5px] text-pretty text-[var(--sp-text-2)]">
                More than {PRACTICAL_HOURS} hours{panels > 1 ? ' a panel' : ''}. {saves ? `Your sky is too bright for it ${filter === 'None' ? 'without a filter' : `in ${filter}`}.` : p.goal === 'deep' ? 'Aim for a good photo, or take it to a darker sky.' : 'It is too faint for your sky and gear; a darker site helps most.'}
              </dd>
            </>
          ) : hours != null ? (
            <>
              <dd className="sp-num mt-0.5 text-[22px] font-semibold first-letter:uppercase">{fmtHours(hours)}</dd>
              <dd className="mt-0.5 text-[12.5px] text-pretty text-[var(--sp-text-2)]">
                {count == null
                  ? nights ? 'More than the next 30 nights offer from here. A darker site or a nearer goal helps most.' : ''
                  : count === 1 ? 'One clear night is enough.' : `About ${count} clear nights${line ? '' : ', counting Moon-free hours only'}.`}
              </dd>
            </>
          ) : (
            <>
              <dd className="mt-0.5 text-[22px] font-semibold">Your choice</dd>
              <dd className="mt-0.5 text-[12.5px] text-pretty text-[var(--sp-text-2)]">{subject.id.startsWith('comet:') ? 'It moves between photos, so stack them on the comet instead of the stars. An hour is a good start; faint ones need more.' : subject.id.startsWith('asteroid:') ? 'It looks like a star that moves: two sets of photos an hour or more apart show which one it is.' : 'Stars come through quickly: 1 hour already looks good, and 3 hours bring out faint ones.'}</dd>
            </>
          )}
        </div>
      </dl>

      {glow && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="sp-label" id="sp-expose-goal">Aim for</span>
          <div className="sp-seg sp-seg-sm" role="radiogroup" aria-labelledby="sp-expose-goal">
            {GOALS.map(([g, l]) => <button key={g} type="button" role="radio" aria-checked={p.goal === g} onClick={() => set({ goal: g })}>{l}</button>)}
          </div>
        </div>
      )}
      {saves && !help.length && <p className="mt-3 text-[12.5px] text-[var(--sp-text-2)]">With {typical.mono ? 'an Hα' : 'a dual-band'} filter about {fmtHours(alt!)} would do {instead}: this nebula glows in a few narrow colors.</p>}

      {core && <p className="mt-3 max-w-[80ch] text-[13px] text-pretty text-[var(--sp-text-2)]">Photos of {fmtLength(photo.sec)} burn out {core.what}. Take {core.count} short ones of {core.sec} s as well, and blend them in when you process.</p>}
      {rgb.length > 0 && !never && <p className="mt-3 max-w-[80ch] text-[13px] text-pretty text-[var(--sp-text-2)]">These hours are for L alone. For a color photo add about {fmtHours(rgb[0].hours ?? 1)} each of R, G and B.</p>}
      {!wrong && (canPlan ? <p className="mt-3 text-[12.5px] text-[var(--sp-text-3)]">This night has {fmtDuration(room.sec)} for it beside the rest of your list, counting a pause of {gapSec} s after each photo.{wet ? ' The forecast is too bad for it, though: another night may be better.' : ''}</p> : <p className="mt-3 text-[13px] text-[var(--sp-text-2)]">{NO_ROOM[room.why ?? 'never']} Pick another night in the Time step.</p>)}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {canPlan && color && <button type="button" className="sp-btn sp-btn-sm" onClick={() => put(lrgb)}>Plan {lrgb.map(shotText).join(', ')}</button>}
        {canPlan && <button type="button" className="sp-btn sp-btn-sm" onClick={() => put(mainPlan)}>Plan {mainPlan.map(shotText).join(' and ')}{color ? ' only' : ' for this night'}</button>}
        {!wrong && !never && <button type="button" className="sp-btn sp-btn-sm" onClick={() => setSaid(onProject({ filter, hours: hours ?? 2 }) ? `Tracking ${subject.name}: ${hours ?? 2} h${filter === 'None' ? '' : ` of ${filter}`} to go. Find it under ${path ? 'Afterwards' : 'My list, Projects'}.` : 'You have the most projects we can keep (60). Remove one to add this.')}>
          Track it over several nights
        </button>}
      </div>
      {said && <p role="status" className="mt-2 text-[12.5px] text-[var(--sp-text-2)]">{said}</p>}
      {help.length > 0 && <div className="sp-panel mt-4"><Suggestions list={help} heading="What would help here" /></div>}

      <Terms title="What do the filters and settings mean?" items={FILTER_TERMS} />
      <details className="mt-3 text-[12px] text-[var(--sp-text-3)]">
        <summary className="cursor-pointer text-[var(--sp-text-2)]">Where these numbers come from</summary>
        <div className="mt-1.5 max-w-[80ch] space-y-1.5 text-pretty">
          <p>
            Sky behind the target in its best hours of the night: {sky.toFixed(1)} magnitudes per square arcsecond{moonUp ? ', Moon included' : ''}. That gives {light < 0.1 ? light.toFixed(3) : light.toFixed(2)} electrons per pixel per second. Read noise: {photo.mode.readNoiseE.toFixed(1)} electrons
            {mine.length ? ', from your own test.' : <>, typical for this kind of camera. <Link href="/tools/photo-check" className="underline underline-offset-2">Test your own camera</Link> for exact values.</>}
          </p>
          <p>Each photo is as long as it takes for read noise to add no more than 5% to the noise of the sky. <Link href="/articles/swamp-read-noise" className="underline underline-offset-2">Why that is enough</Link></p>
          {glow && <p>The hours aim for the target’s fainter parts in a sky without the Moon, taken as {glow.mag.toFixed(1)} per square arcsecond from {glow.from === 'catalogue' ? 'its listed brightness and size' : glow.from === 'sharpless' ? 'its brightness class in Sharpless’s list' : glow.from === 'heart' ? 'the bright part people photograph it for; the faint wings around it take many times longer' : 'what is typical for its kind, as no usable brightness is listed'}. It is a rough guide: half or twice as long is normal, depending on the target and on how clean you want it.</p>}
        </div>
      </details>
    </section>
  )
}
