'use client'
import { useMemo, useState } from 'react'
import { Slider } from '@/components/power-check/NightSection'
import { formatDate } from '@/lib/astronomy/time'
import type { ForecastHistory } from '@/lib/astronomy/forecast-history'
import { HELD, noonOf, stripNights, swings } from '@/lib/scorecard/nights'
import { CLEAR_CALL, type Place } from '@/lib/scorecard/engine'
import type { Load } from './useForecast'

const ROWS = [{ i: 3, label: '3 days' }, { i: 2, label: '2 days' }, { i: 1, label: '1 day' }, { i: 0, label: 'Last run' }]

function Strip({ history, place, now }: { history: ForecastHistory; place: Place; now: Date }) {
  const nights = useMemo(() => stripNights(history, place, now), [history, place, now])
  const table = useMemo(() => swings(nights), [nights])
  const [picked, setPicked] = useState<number | null>(null)
  if (!table) return <p className="bf-help">The archive has too few nights for this place to say anything.</p>
  const at = Math.min(picked ?? nights.length - 1, nights.length - 1)
  const date = (k: number) => formatDate(noonOf(nights[k].night, place.timezone), place.timezone)
  const say = (v: number | null) => (v === null ? 'none' : `${v}%`)
  const first = table[0], far = table[table.length - 1]
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setPicked(Math.min(nights.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * nights.length))))
  }
  return (
    <>
      <p className="ws-lead">
        A forecast made a day ahead ended up {Math.round(first.change)} points from the last one on average{far !== first && <>, and {far.lead} days ahead, {Math.round(far.change)} points</>}.
        {far !== first && far.clearCalls >= 3 && ` Of ${far.clearCalls} clear nights promised ${far.lead} days ahead, ${far.held} still looked clear in the end.`}
      </p>
      <div className="ws-strip" aria-hidden>
        {ROWS.map((r) => <span key={r.i} className="ws-strip-label" style={{ gridRow: 4 - r.i }}>{r.label}</span>)}
        <div className="ws-cells" style={{ gridTemplateColumns: `repeat(${nights.length}, minmax(0, 1fr))` }} onPointerMove={pick} onPointerDown={pick}>
          {ROWS.flatMap((r) => nights.map((n) => {
            const c = n.cloud[r.i]
            return <span key={`${r.i}-${n.night}`} data-none={c === null || undefined} style={c === null ? undefined : { '--clear': `${100 - c}%` } as React.CSSProperties} />
          }))}
          <span className="ws-cursor" style={{ left: `${(at / nights.length) * 100}%`, width: `${100 / nights.length}%` }} />
        </div>
      </div>
      <div className="ws-strip-foot" aria-hidden><span>{date(0)}</span><span className="ws-scale">Overcast<i />Clear</span><span>{date(nights.length - 1)}</span></div>
      <div className="ws-pick">
        <Slider label="Look at one night" value={at} min={0} max={nights.length - 1} text={date(at)} onChange={setPicked} />
        <p role="status">Cloud forecast 3 days ahead <b>{say(nights[at].cloud[3])}</b>, 2 days <b>{say(nights[at].cloud[2])}</b>, 1 day <b>{say(nights[at].cloud[1])}</b>, last run <b>{say(nights[at].cloud[0])}</b>.</p>
      </div>
      <div className="bf-scroll">
        <table className="bf-table ws-table">
          <caption className="sr-only">How earlier forecasts compare with the last one, over {nights.length} nights</caption>
          <thead><tr><th scope="col">Made</th><th scope="col">Average change</th><th scope="col">Promised clear</th><th scope="col">Stayed clear</th></tr></thead>
          <tbody>{table.map((r) => <tr key={r.lead}><th scope="row">{r.lead === 1 ? '1 day ahead' : `${r.lead} days ahead`}</th><td>{Math.round(r.change)} pts</td><td>{r.clearCalls}</td><td>{r.held}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="bf-help ws-lead">Clear means {CLEAR_CALL}% cloud or less when promised, and {HELD}% or less in the last run. The last run is still a forecast, so this shows how steady the forecast is, not how right. Your own record above shows that.</p>
    </>
  )
}

export function SwingSection({ place, history, retry, now }: { place: Place | null; history: Load<ForecastHistory>; retry: () => void; now: Date }) {
  return (
    <section className="pc-ladder" aria-labelledby="swing-h" data-tour="swing">
      <h2 id="swing-h">How often the forecast changes its mind</h2>
      {!place ? <p className="bf-help">Set your place to see the last two months of cloud forecasts there.</p>
        : history.state === 'loading' ? <p className="bf-help" role="status">Reading two months of past forecasts.</p>
          : history.state === 'failed' ? <p className="bf-help" role="status">Past forecasts did not load. <button type="button" className="bf-link" onClick={retry}>Try again</button></p>
            : <Strip history={history.data} place={place} now={now} />}
    </section>
  )
}
