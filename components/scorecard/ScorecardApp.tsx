'use client'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BuiltBy } from '@/components/BuiltBy'
import { loadCatalogue } from '@/components/store/client'
import { Drawer } from '@/components/backfocus/fields'
import { Suggestions } from '@/components/suite/Suggestions'
import { ToolHeader } from '@/components/suite/ToolHeader'
import { CLEAR_CALL, CLOUDY_CALL, MIN_NIGHTS, SOURCES, atSite, biasOf, type Session, type SourceId } from '@/lib/scorecard/engine'
import { lastNight } from '@/lib/scorecard/nights'
import { EMPTY, EXAMPLE, EXAMPLE_PLACE, keyOf, toCsv, type RecordData } from '@/lib/scorecard/record'
import { loadCopy, useRecord } from '@/lib/scorecard/store'
import { nightsText } from '@/lib/scorecard/advice'
import { useProfile } from '@/lib/sky-planner/profile-store'
import type { StoreItem } from '@/lib/store/item'
import { suggestWeather, weatherNeedsStore } from '@/lib/suggest/weather'
import { LogSection } from './LogSection'
import { PlaceSection } from './PlaceSection'
import { RecordSection } from './RecordSection'
import { SwingSection } from './SwingSection'
import { TOUR } from './tour'
import { useForecast } from './useForecast'

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

function CopyDrawer({ record }: { record: RecordData }) {
  const file = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')
  const n = record.sessions.length
  const load = async (f: File | undefined) => {
    if (!f) return
    const got = f.size > 5_000_000 ? null : loadCopy(await f.text().catch(() => ''))
    setMessage(got === null ? 'That file is not a scorecard copy.' : `Loaded ${nightsText(got)}.`)
  }
  return (
    <Drawer title="Save or load a copy" hint={n ? `${nightsText(n)} in this browser` : 'Your record stays in this browser'}>
      <p>There is no account, so this browser holds the only record. A copy keeps it safe, and moves it to another device. It includes your place, to about half a mile.</p>
      <div className="bf-actions ws-lead">
        <button type="button" className="bf-btn" disabled={!n} onClick={() => download('maxon-scorecard.json', 'application/json', JSON.stringify(record))}>Save a copy</button>
        <button type="button" className="bf-btn" disabled={!n} onClick={() => download('maxon-scorecard.csv', 'text/csv', `\uFEFF${toCsv(record.sessions)}`)}>Save as a spreadsheet</button>
        <button type="button" className="bf-btn" onClick={() => file.current?.click()}>Load a copy</button>
        <input ref={file} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-label="Scorecard copy to load" onChange={(e) => {
          void load(e.target.files?.[0])
          e.target.value = ''
        }} />
      </div>
      <p className="bf-help" role="status">{message}</p>
    </Drawer>
  )
}

function MethodDrawer() {
  return (
    <Drawer title="Sources and method" hint="How the score works, and what it cannot know">
      <div className="pc-method">
        <div>
          <h3>The score</h3>
          <dl className="bf-math-dl">
            <dt>Cloud</dt><dd className="bf-eq">100 − distance from what you saw</dd>
            <dt>Seeing, transparency</dt><dd className="bf-eq">100 − 25 per step</dd>
            <dt>Together</dt><dd className="bf-eq">cloud 60%, the others 20% each</dd>
          </dl>
          <p>Nobody can judge cloud to the percent, so each answer is a range. A forecast inside it counts as right, and a miss is measured from the nearest edge. Parts you did not rate are left out.</p>
          <h3>The lean</h3>
          <p>The average miss over your nights. The tool names a direction only after {MIN_NIGHTS} nights, and only if the average is at least 5 points and larger than its 95% range (Student’s t). Until then tonight’s forecast is not corrected.</p>
          <p>Said clear means {CLEAR_CALL}% cloud or less. Said cloudy means {CLOUDY_CALL}% or more.</p>
        </div>
        <div>
          <h3>What to keep in mind</h3>
          <ul>
            <li>“The day before” is the forecast made 24 hours ahead of each hour, not one bulletin.</li>
            <li>Forecasts describe an area several miles wide. A hill or a lake can make your sky differ for good reasons.</li>
            <li>The weights, the ranges and the steps are this tool’s own choices.</li>
            <li>Only you can say how the sky was. If you score only good nights, the record leans that way too.</li>
            <li>Five nights are a start. Seasons differ, so keep scoring.</li>
          </ul>
          <h3>From 7Timer! to five steps</h3>
          <p>7Timer! rates seeing and transparency in 8 classes. Classes 1 and 2 become 5, then 3 and 4 become 4, 5 and 6 become 3, 7 becomes 2, and 8 becomes 1. Past values are not archived, so they are only filled in for nights when you opened this page before dark.</p>
        </div>
        <div className="pc-sources">
          <h3>Sources</h3>
          <ul>
            <li><a href="https://open-meteo.com/en/docs/previous-runs-api" target="_blank" rel="noopener noreferrer">Open-Meteo, Previous Model Runs API</a><span>What was forecast one, two and three days ahead. Weather data by Open-Meteo.com, CC BY 4.0, averaged over your hours.</span></li>
            <li><a href="https://www.7timer.info" target="_blank" rel="noopener noreferrer">7Timer! ASTRO</a><span>Tonight’s seeing and transparency.</span></li>
            <li><a href="https://arxiv.org/abs/1011.3863" target="_blank" rel="noopener noreferrer">Ye, forecasting cloud and seeing for astronomy (2010)</a><span>Checked one global forecast at three observatories. It promised too much cloud at all three, by amounts that differed widely. That is why this tool measures your own site.</span></li>
            <li><a href="https://www.ecmwf.int/sites/default/files/elibrary/2015/17326-skill-ecmwf-cloudiness-forecasts.pdf" target="_blank" rel="noopener noreferrer">ECMWF, skill of cloudiness forecasts (2015)</a><span>For cloud at a given hour in the mid-latitudes, forecasts beat the local average only out to two or three days. That is why this tool stops at three.</span></li>
          </ul>
        </div>
      </div>
    </Drawer>
  )
}

/** Check My Photo links here with the evening and the hours of good photos. */
function fromLink(): { night: string; hours: number } | null {
  const q = new URLSearchParams(window.location.search), night = q.get('night') ?? '', hours = Number(q.get('hours'))
  return /^20[2-9]\d-\d\d-\d\d$/.test(night) && !Number.isNaN(Date.parse(night)) && Date.parse(night) <= Date.now() && hours > 0 && hours < 24 ? { night, hours } : null
}

const NO_NIGHTS: Session[] = []

function Scorecard({ record, now, ready }: { record: RecordData; now: Date; ready: boolean }) {
  const { place, sessions } = record
  const { history, retryHistory, conditions, retryConditions } = useForecast(place)
  const [night, setNight] = useState<string | null>(null)
  const [link] = useState(() => (ready ? fromLink() : null))
  const [wanted, setWanted] = useState<SourceId | null>(null)
  const here = useMemo(() => (place ? atSite(sessions, place) : NO_NIGHTS), [sessions, place])
  // The forecast with the most nights leads, unless another is chosen.
  const sources = SOURCES.map((s) => ({ id: s.id, n: here.filter((x) => x.source === s.id).length })).filter((s) => s.n > 0).sort((a, b) => b.n - a.n).map((s) => s.id)
  const source = wanted && sources.includes(wanted) ? wanted : (sources[0] ?? 'auto')
  const mine = useMemo(() => here.filter((s) => s.source === source), [here, source])
  const bias = useMemo(() => biasOf(mine), [mine])
  // Tonight's figure comes from Open-Meteo, so only its own record may correct it.
  const tonightBias = useMemo(() => biasOf(here.filter((s) => s.source === 'auto')), [here])
  const example = here.length === 0
  const shown = example ? EXAMPLE : mine

  const hardware = useProfile()?.hardware ?? null
  const needsStore = weatherNeedsStore(here, hardware)
  const [items, setItems] = useState<StoreItem[] | null>(null)
  useEffect(() => {
    if (!needsStore || items) return
    let live = true
    loadCatalogue().then((x) => live && setItems(x), () => {})
    return () => { live = false }
  }, [needsStore, items])
  const help = useMemo(() => (needsStore && !items ? [] : suggestWeather(here, hardware, items ?? [])), [here, hardware, items, needsStore])

  const chosen = night ?? link?.night ?? lastNight(now, (place ?? EXAMPLE_PLACE).timezone)
  const key = place && keyOf({ night: chosen, place })
  return (
    <>
      <PlaceSection key={place ? `${place.lat},${place.lon}` : ''} place={place} conditions={conditions} retry={retryConditions} bias={tonightBias} now={now} />
      <LogSection ready={ready} place={place} night={chosen} goodHours={link?.night === chosen ? link.hours : undefined} onNight={setNight} now={now} history={history} retry={retryHistory}
        saved={sessions.find((s) => keyOf(s) === key)} kept={record.kept.find((k) => place && k.night === chosen && k.lat === place.lat && k.lon === place.lon)} />
      <RecordSection sessions={shown} bias={example ? EXAMPLE_BIAS : bias} example={example} sources={sources} source={example ? 'app' : source} onSource={setWanted} onPick={(s) => {
        setNight(s.night)
        document.getElementById('log')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      }} />
      <Suggestions list={help} heading="What would win back time" action={(s) => (s.id === 'weather-power' ? <Link href="/tools/power-check" className="sug-link">Open the 12V tool</Link> : null)} />
      <SwingSection place={place} history={history} retry={retryHistory} now={now} />
      <div className="pc-drawers">
        <div data-tour="copy"><CopyDrawer record={record} /></div>
        <MethodDrawer />
      </div>
    </>
  )
}
const EXAMPLE_BIAS = biasOf(EXAMPLE)
const SERVER_NOW = new Date(0)

export function ScorecardApp() {
  const record = useRecord()
  // One clock for the visit, so nothing shifts while someone fills in the form.
  const [now] = useState(() => (typeof window === 'undefined' ? SERVER_NOW : new Date()))
  return (
    <div className="bf pc ws">
      <ToolHeader tour={TOUR} />
      <main className="bf-wrap">
        <div className="bf-title">
          <h1>Weather Bias <span>&amp; Session Scorecard</span></h1>
          <p>Was the forecast right? Say what you really saw, and learn whether it runs too gloomy or too hopeful where you observe, and what keeps cutting your nights short.</p>
        </div>
        {/* The server knows neither the place nor the hour, so it renders the empty form. */}
        <Scorecard key={record ? 'mine' : 'server'} record={record ?? EMPTY} now={record ? now : SERVER_NOW} ready={record !== null} />
      </main>
      <footer className="bf-footer bf-wrap">
        <span>Your nights are saved only in this browser. Forecasts by <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo.com</a> (CC BY 4.0) and 7Timer!</span>
        <div><Link href="/">MaxonOptics</Link><BuiltBy quiet /></div>
      </footer>
    </div>
  )
}
