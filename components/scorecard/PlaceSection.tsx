'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { LocateFixed } from 'lucide-react'
import { corrected, SEEING, TRANSPARENCY, type Bias, type Place } from '@/lib/scorecard/engine'
import { DEW_GAP, gapText, mph, planningText } from '@/lib/scorecard/advice'
import { tonightOf } from '@/lib/scorecard/nights'
import { keepForecast, setPlace } from '@/lib/scorecard/store'
import type { SkyConditionsPayload } from '@/lib/astronomy/weather'
import { formatTime, isValidTimeZone, tonightNoon } from '@/lib/astronomy/time'
import type { Load } from './useForecast'

interface Found { label: string; lat: number; lon: number; timezone: string | null }

function PlacePicker({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const choose = (f: Found) => {
    setPlace({ label: f.label, lat: f.lat, lon: f.lon, timezone: f.timezone && isValidTimeZone(f.timezone) ? f.timezone : Intl.DateTimeFormat().resolvedOptions().timeZone })
    onDone()
  }
  const lookup = async (params: string) => {
    setBusy(true)
    setError(null)
    setFound([])
    try {
      const r = await fetch(`/api/geocode?${params}`)
      const j = (await r.json()) as { results?: Found[]; error?: string }
      if (!r.ok) throw new Error(j.error)
      if (!j.results?.length) setError('No place matched. Check the spelling, or try a larger town nearby.')
      else if (j.results.length === 1) return choose(j.results[0])
      else setFound(j.results)
    } catch (e) {
      setError((e instanceof Error && e.message) || 'The place search did not answer. Try again.')
    }
    setBusy(false)
  }
  const locate = () => {
    if (!('geolocation' in navigator)) return setError('This browser cannot share its location. Type a ZIP code or a city.')
    setBusy(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (p) => void lookup(`lat=${p.coords.latitude.toFixed(2)}&lon=${p.coords.longitude.toFixed(2)}`),
      () => {
        setBusy(false)
        setError('Your location is not available. Type a ZIP code or a city.')
      },
      { timeout: 10000, maximumAge: 600000 },
    )
  }
  return (
    <div className="ws-place">
      <form className="ws-search" onSubmit={(e) => {
        e.preventDefault()
        if (query.trim().length < 2) setError('Type a ZIP code or a city.')
        else void lookup(`q=${encodeURIComponent(query.trim())}`)
      }}>
        <span className="bf-stack">
          <label htmlFor="ws-q" className="bf-field-label">US ZIP code or city</label>
          <input id="ws-q" className="bf-input" type="text" maxLength={80} autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
        </span>
        <button type="submit" className="bf-btn" disabled={busy}>{busy ? 'Looking' : 'Find'}</button>
        <button type="button" className="bf-btn" disabled={busy} onClick={locate}><LocateFixed size={14} strokeWidth={1.5} aria-hidden /> Use my location</button>
        {onCancel && <button type="button" className="bf-link" onClick={onCancel}>Cancel</button>}
      </form>
      {error && <p className="bf-error" role="alert">{error}</p>}
      {found.length > 0 && (
        <ul className="ws-matches" aria-label="Matching places">
          {found.map((f) => <li key={`${f.lat},${f.lon}`}><button type="button" onClick={() => choose(f)}>{f.label}</button></li>)}
        </ul>
      )}
    </div>
  )
}

function Readout({ place, conditions, retry, bias, now }: { place: Place; conditions: Load<SkyConditionsPayload>; retry: () => void; bias: Bias; now: Date }) {
  const noon = useMemo(() => tonightNoon(now, place.timezone), [now, place.timezone])
  const t = useMemo(() => (conditions.state === 'ready' ? tonightOf(conditions.data, place, noon) : null), [conditions, place, noon])
  // Kept before dark only: afterwards it would no longer be the forecast the plan was made with.
  useEffect(() => {
    if (t && (t.seeing || t.transparency) && new Date() < t.window.darkStart) keepForecast({ night: t.night, lat: place.lat, lon: place.lon, seeing: t.seeing, transparency: t.transparency })
  }, [t, place])
  if (conditions.state === 'loading') return <p className="bf-headline" role="status">Reading tonight’s forecast.</p>
  if (!t || (t.cloud === null && !t.seeing)) return <p className="bf-headline" role="status">Tonight’s forecast did not load. You can still score past nights. <button type="button" className="bf-link" onClick={retry}>Try again</button></p>
  const fixed = t.cloud === null ? null : corrected(t.cloud, bias)
  const plan = planningText(bias)
  return (
    <>
      <p className="bf-delta" data-unknown={t.cloud === null || undefined}>{t.cloud === null ? 'Unknown' : <>{fixed ?? t.cloud}<span>% cloud</span></>}</p>
      <p className="bf-headline" role="status">
        {t.cloud === null ? 'The cloud forecast did not load.'
          : fixed === null ? `The forecast for tonight’s dark hours, ${formatTime(t.window.darkStart, place.timezone)} to ${formatTime(t.window.darkEnd, place.timezone)}. ${bias.n >= 5 ? 'Your record gives no reason to change it.' : 'With five scored nights, your own record can correct it.'}`
            : `The forecast says ${t.cloud}%. Your ${bias.n} scored nights here say to expect about ${fixed}%. ${plan}`}
      </p>
      <dl className="bf-sum">
        {t.windKph !== null && <div><dt>Strongest wind</dt><dd>{mph(t.windKph)} mph</dd></div>}
        {t.dewGap !== null && <div data-total={t.dewGap <= DEW_GAP || undefined}><dt>{t.dewGap <= DEW_GAP ? 'Dew likely, air above dew point by' : 'Air above dew point by'}</dt><dd>{gapText(t.dewGap)}</dd></div>}
        {t.seeing && <div><dt>Seeing</dt><dd>{SEEING[t.seeing]}, {t.seeing}/5</dd></div>}
        {t.transparency && <div><dt>Transparency</dt><dd>{TRANSPARENCY[t.transparency]}, {t.transparency}/5</dd></div>}
      </dl>
    </>
  )
}

export function PlaceSection({ place, conditions, retry, bias, now }: { place: Place | null; conditions: Load<SkyConditionsPayload>; retry: () => void; bias: Bias; now: Date }) {
  const [editing, setEditing] = useState(false)
  return (
    <section aria-labelledby="site-h">
      <div className="bf-work pc-work">
        <div data-tour="site">
          <div className="bf-section-head"><h2 id="site-h">Where you observe</h2></div>
          {place && !editing ? (
            <div className="ws-here">
              <p className="ws-name">{place.label}</p>
              <button type="button" className="bf-btn" onClick={() => setEditing(true)}>Change place</button>
            </div>
          ) : <PlacePicker onDone={() => setEditing(false)} onCancel={place ? () => setEditing(false) : undefined} />}
          <p className="bf-help ws-lead">{place
            ? 'Nights within 15 miles of here share one record. Other places keep their own.'
            : 'Forecasts are off in local ways, so a record belongs to one place. Yours is saved only in this browser.'}</p>
          {place && <p className="ws-lead"><Link href="/tools/sky-planner" className="ws-link">Plan tonight’s targets in Sky Explorer</Link></p>}
        </div>
        <div className="bf-readout" data-tour="tonight">
          <h3 className="pc-over">Tonight</h3>
          {place ? <Readout place={place} conditions={conditions} retry={retry} bias={bias} now={now} /> : <p className="bf-headline">Set a place to see tonight’s forecast.</p>}
        </div>
      </div>
    </section>
  )
}
