'use client'
import Link from 'next/link'
import { useId, useMemo, useState } from 'react'
import { Choice, NumField, Select } from '@/components/backfocus/fields'
import { Slider } from '@/components/power-check/NightSection'
import { HISTORY_DAYS, type ForecastHistory } from '@/lib/astronomy/forecast-history'
import { dateKeyIn, formatDate, formatTime } from '@/lib/astronomy/time'
import { gapText, hoursOf, mph, nextTime, nightHeadline } from '@/lib/scorecard/advice'
import { CLOUD_SEEN, LOST, SEEING, SOURCES, TRANSPARENCY, scoreNight, type CloudSeen, type LostTo, type Place, type Rating, type Session, type SourceId } from '@/lib/scorecard/engine'
import { darkHours, nightForecast, noonOf, windowOf } from '@/lib/scorecard/nights'
import { EXAMPLE_PLACE, NOTE_MAX, keyOf, type Kept } from '@/lib/scorecard/record'
import { removeSession, saveSession } from '@/lib/scorecard/store'
import type { Load } from './useForecast'

const HOUR = 3600000
const RATINGS: Rating[] = [5, 4, 3, 2, 1]

function RatingSelect({ label, names, empty, value, onChange }: { label: string; names: Record<Rating, string>; empty: string; value: Rating | undefined; onChange: (v: Rating | undefined) => void }) {
  return (
    <Select showLabel label={label} value={String(value ?? '')} onChange={(v) => onChange(v ? (Number(v) as Rating) : undefined)}>
      <option value="">{empty}</option>
      {RATINGS.map((r) => <option key={r} value={r}>{r}, {names[r].toLowerCase()}</option>)}
    </Select>
  )
}

interface Props { place: Place; night: string; onNight: (n: string) => void; now: Date; saved: Session | undefined; kept: Kept | undefined; history: Load<ForecastHistory>; retry: () => void; /** Hours of good photos, when Check My Photo sent the visitor here */ goodHours?: number; demo?: boolean }

function LogForm({ place, night, onNight, now, saved, kept, history, retry, goodHours, demo = false }: Props) {
  const tz = place.timezone
  const noon = useMemo(() => noonOf(night, tz), [night, tz])
  const w = useMemo(() => windowOf(place, noon), [place, noon])
  const dark = darkHours(noon, w)
  const dateId = useId(), noteId = useId()
  const [start, setStart] = useState(saved?.start ?? dark.start)
  const [end, setEnd] = useState(saved?.end ?? Math.min(dark.end, dark.start + 5))
  const [source, setSource] = useState<SourceId>(saved?.source ?? (demo ? 'app' : 'auto'))
  const [typed, setTyped] = useState<number | undefined>(saved && saved.source !== 'auto' ? saved.forecast.cloud : demo ? 62 : undefined)
  const [seeing, setSeeing] = useState<Rating | undefined>(saved?.forecast.seeing ?? kept?.seeing ?? undefined)
  const [transparency, setTransparency] = useState<Rating | undefined>(saved?.forecast.transparency ?? kept?.transparency ?? undefined)
  const [cloud, setCloud] = useState<CloudSeen | null>(saved?.seen.cloud ?? null)
  const [sawSeeing, setSawSeeing] = useState<Rating | undefined>(saved?.seen.seeing)
  const [sawTransparency, setSawTransparency] = useState<Rating | undefined>(saved?.seen.transparency)
  const [out, setOut] = useState(saved ? saved.usedHours !== null : true)
  /** Null means the whole session */
  const [used, setUsed] = useState<number | null>(saved ? saved.usedHours : goodHours ? Math.max(0.5, Math.round(goodHours * 2) / 2) : null)
  const [lost, setLost] = useState<LostTo[]>(saved?.lost ?? [])
  const [note, setNote] = useState(saved?.note ?? '')
  const [status, setStatus] = useState<'idle' | 'saved' | 'blocked'>('idle')
  const edit = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => {
    setStatus('idle')
    fn(...a)
  }

  const archive = useMemo(() => (history.state === 'ready' ? nightForecast(history.data, noon, start, end) : null), [history, noon, start, end])
  const sameHours = saved?.start === start && saved.end === end
  const auto = archive?.cloud[1] ?? (saved?.source === 'auto' && sameHours ? saved.forecast.cloud : null)
  const promised = source === 'auto' ? auto : (typed ?? null)
  const planned = end - start
  const usedHours = Math.min(used ?? planned, planned)
  const begun = noon.getTime() + start * HOUR <= now.getTime()

  const draft: Session | null = promised === null || cloud === null ? null : {
    night, place, start, end, source,
    forecast: {
      cloud: promised, seeing, transparency,
      leads: source === 'auto' ? (archive ? archive.cloud.slice(1) : saved?.forecast.leads) : undefined,
      windKph: archive?.windKph ?? saved?.forecast.windKph, dewGap: archive?.dewGap ?? saved?.forecast.dewGap,
    },
    seen: { cloud, seeing: sawSeeing, transparency: sawTransparency },
    usedHours: out ? usedHours : null, lost: out && usedHours < planned ? lost : [], note: note.trim(),
  }
  const result = draft && scoreNight(draft)
  const tips = draft ? nextTime(draft) : []

  const from = Math.min(start, Math.floor(((w.sunset ?? w.darkStart).getTime() - noon.getTime()) / HOUR))
  const to = Math.max(end, Math.ceil(((w.sunrise ?? w.darkEnd).getTime() - noon.getTime()) / HOUR))
  const hours = Array.from({ length: Math.max(1, to - from + 1) }, (_, i) => from + i)
  const at = (h: number) => formatTime(new Date(noon.getTime() + h * HOUR), tz)

  return (
    <div className="bf-work pc-work">
      <div>
        <div className="bf-section-head"><h2 id="log-h">Score a night</h2></div>
        {demo && <p className="ws-example"><b>Try it out.</b> Once your place is set, the forecast fills itself in and you can save.</p>}
        <div className="ws-row ws-when" data-tour="night">
          <span className="bf-stack">
            <label htmlFor={dateId} className="bf-field-label">Evening of</label>
            <input id={dateId} type="date" className="bf-input" value={night} max={dateKeyIn(now, tz)} min="2020-01-01" onChange={(e) => e.target.validity.valid && e.target.value && onNight(e.target.value)} />
          </span>
          <Select showLabel label="From" value={String(start)} onChange={edit((v: string) => {
            const s = Number(v)
            setStart(s)
            if (end <= s) setEnd(s + 1)
          })}>{hours.slice(0, -1).map((h) => <option key={h} value={h}>{at(h)}</option>)}</Select>
          <Select showLabel label="Until" value={String(end)} onChange={edit((v: string) => setEnd(Number(v)))}>
            {[...hours, ...(end > to ? [end] : [])].filter((h) => h > start).map((h) => <option key={h} value={h}>{at(h)}</option>)}
          </Select>
        </div>

        <div className="ws-block" data-tour="forecast">
          <h3>What was forecast</h3>
          <div className="ws-row ws-said">
            <Select showLabel label="Forecast you planned with" value={source} onChange={edit((v: string) => setSource(v as SourceId))}>
              {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </Select>
            {source === 'auto'
              ? <span className="bf-stack"><span className="bf-field-label">Cloud</span><output className="ws-auto">{auto === null ? 'none' : `${auto}%`}</output></span>
              : <NumField showLabel="Cloud" label="Forecast cloud" unit="%" max={100} placeholder="0 to 100" value={typed} onChange={edit(setTyped)} />}
            <RatingSelect label="Seeing" names={SEEING} empty="Not given" value={seeing} onChange={edit(setSeeing)} />
            <RatingSelect label="Transparency" names={TRANSPARENCY} empty="Not given" value={transparency} onChange={edit(setTransparency)} />
          </div>
          {source === 'auto' && auto === null && (
            <p className="pc-finding" role="status" data-severity={history.state === 'failed' ? 'warn' : undefined}>
              {demo ? 'Set your place at the top, and this fills itself in.'
                : history.state === 'loading' ? 'Looking up what was forecast.'
                : history.state === 'failed' ? <>Past forecasts did not load. <button type="button" className="bf-link" onClick={retry}>Try again</button>, or choose the forecast you used and type its number.</>
                  : `No forecast is on file for these hours. The archive covers the last ${HISTORY_DAYS} nights. Choose the forecast you used and type its number.`}
            </p>
          )}
          {source === 'auto' && archive && (archive.windKph !== null || archive.dewGap !== null) && (
            <p className="bf-help">Also forecast that day{archive.windKph !== null && <>: wind up to {mph(archive.windKph)} mph</>}{archive.dewGap !== null && <>{archive.windKph !== null ? ', and' : ':'} air within {gapText(archive.dewGap)} of its dew point</>}.</p>
          )}
        </div>

        <div className="ws-block" data-tour="seen">
          <h3>What you saw</h3>
          <Choice<string> legend="Cloud, for most of that time" value={cloud === null ? '' : String(cloud)} onChange={edit((v: string) => setCloud(Number(v) as CloudSeen))}
            options={CLOUD_SEEN.map((c) => ({ value: String(c.value), label: <>{c.label} <small>{c.help}</small></> }))} />
          <div className="ws-row ws-two">
            <RatingSelect label="Seeing: how steady were the stars?" names={SEEING} empty="Did not check" value={sawSeeing} onChange={edit(setSawSeeing)} />
            <RatingSelect label="Transparency: how dark and crisp was the sky?" names={TRANSPARENCY} empty="Did not check" value={sawTransparency} onChange={edit(setSawTransparency)} />
          </div>
        </div>

        <div className="ws-block" data-tour="lost">
          <h3>Your time</h3>
          <label className="bf-check"><input type="checkbox" checked={!out} onChange={edit((e: React.ChangeEvent<HTMLInputElement>) => setOut(!e.target.checked))} /> I stayed in and only looked outside</label>
          {out && <Slider label="Hours you could use" value={usedHours} min={0} max={planned} step={0.5} text={`${hoursOf(usedHours)} of ${planned} h`} onChange={edit(setUsed)} />}
          {goodHours && !saved && <p className="bf-help">From Check My Photo: {hoursOf(Math.max(0.5, Math.round(goodHours * 2) / 2))} h of good exposures. Change it if you also observed by eye.</p>}
          {out && usedHours < planned && (
            <fieldset className="bf-choice">
              <legend>What cost you the rest?</legend>
              {LOST.map((l) => <label key={l.id}><input type="checkbox" checked={lost.includes(l.id)} onChange={edit(() => setLost((x) => (x.includes(l.id) ? x.filter((y) => y !== l.id) : [...x, l.id])))} /><span>{l.label}</span></label>)}
            </fieldset>
          )}
          <span className="bf-stack ws-note">
            <label htmlFor={noteId} className="bf-field-label">Note to yourself, optional</label>
            <input id={noteId} className="bf-input" maxLength={NOTE_MAX} value={note} onChange={(e) => edit(setNote)(e.target.value)} />
          </span>
        </div>
      </div>

      <div className="bf-readout" data-tour="score">
        <h3 className="pc-over">Forecast score, {formatDate(noon, tz)}</h3>
        <p className="bf-delta" data-unknown={!result || undefined}>{result ? <>{result.score}<span> of 100</span></> : 'Not yet'}</p>
        <p className="bf-headline" role="status">{draft ? nightHeadline(draft) : promised === null ? 'The forecast is still missing.' : 'Choose how cloudy it was, and the score appears here.'}</p>
        {result && draft && (
          <dl className="bf-sum">
            {result.parts.map((p) => <div key={p.id}><dt>{p.label}</dt><dd>{p.points}</dd></div>)}
            {draft.usedHours !== null && <div data-total><dt>Hours used</dt><dd>{hoursOf(draft.usedHours)} of {planned}</dd></div>}
          </dl>
        )}
        {tips.length > 0 && (
          <div className="bf-block">
            <h3>For next time</h3>
            <ul className="bf-findings">{tips.map((t) => <li key={t.text}>{t.text} {t.href && <Link href={t.href} className="ws-link">{t.link}</Link>}</li>)}</ul>
          </div>
        )}
        <div className="ws-save">
          <button type="button" className="bf-btn bf-tour-next" disabled={!draft || !begun || demo} onClick={() => draft && setStatus(saveSession(draft) ? 'saved' : 'blocked')}>{saved ? 'Save changes' : 'Save this night'}</button>
          {saved && <button type="button" className="bf-link" onClick={() => removeSession(keyOf(saved))}>Remove it</button>}
        </div>
        <p className="bf-help" role="status">
          {demo ? 'Set your place at the top to save nights.' : !begun ? 'This night has not started yet.' : status === 'saved' ? 'Saved. It is in your record below.' : status === 'blocked' ? 'This browser does not allow saving, so the night is lost when you close the page. Save a copy at the bottom of the page.' : ''}
        </p>
      </div>
    </div>
  )
}

/** `ready` is false on the server, which does not know the date. Without a place the form can be tried, but not saved. */
export function LogSection({ place, ready, ...p }: Omit<Props, 'place' | 'demo'> & { place: Place | null; ready: boolean }) {
  return (
    <section className="pc-section" id="log" aria-labelledby="log-h">
      {/* Another night, or another place, is another form. */}
      {ready ? <LogForm key={keyOf({ night: p.night, place: place ?? EXAMPLE_PLACE })} {...p} place={place ?? EXAMPLE_PLACE} demo={!place} /> : (
        <div className="ws-wait"><h2 id="log-h">Score a night</h2><p className="bf-help">The tool looks up what was forecast, and you only say what you saw.</p></div>
      )}
    </section>
  )
}
