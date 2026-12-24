'use client'
import { useState } from 'react'
import { formatDate } from '@/lib/astronomy/time'
import { VERDICT, hoursOf, needsCloudyNights, nightsText, planningText, sourceName, verdictText } from '@/lib/scorecard/advice'
import { CLOUD_SEEN, MIN_NIGHTS, missByLead, scoreNight, stepBias, timeKept, type Bias, type Session, type SourceId } from '@/lib/scorecard/engine'
import { noonOf } from '@/lib/scorecard/nights'
import { keyOf } from '@/lib/scorecard/record'
import { Select } from '@/components/backfocus/fields'

const FIRST = 12
const steps = (x: number) => `${Math.abs(x).toFixed(1)} steps ${x < 0 ? 'worse' : 'better'}`

function Row({ s, onPick }: { s: Session; onPick?: (s: Session) => void }) {
  const [lo, hi] = CLOUD_SEEN[s.seen.cloud].range
  const seen = CLOUD_SEEN[s.seen.cloud].label
  const date = formatDate(noonOf(s.night, s.place.timezone), s.place.timezone)
  return (
    <li>
      <span className="ws-date">{onPick ? <button type="button" className="bf-link" aria-label={`Open ${date}`} onClick={() => onPick(s)}>{date}</button> : date}</span>
      <span className="ws-track" aria-hidden title={`${date}: ${s.forecast.cloud}% forecast, ${seen.toLowerCase()} seen`}>
        <span className="ws-seen" style={{ left: `${lo}%`, width: `${hi - lo}%` }} />
        <span className="ws-tick" style={{ left: `${s.forecast.cloud}%` }} />
      </span>
      <span className="ws-words">{s.forecast.cloud}% forecast, saw {seen.toLowerCase()}</span>
      <span className="ws-score"><span className="sr-only">Score </span>{scoreNight(s).score}</span>
    </li>
  )
}

export function RecordSection({ sessions, bias, example, sources, source, onSource, onPick }: {
  sessions: Session[]
  bias: Bias
  example: boolean
  /** The forecasts this place has nights for */
  sources: SourceId[]
  source: SourceId
  onSource: (s: SourceId) => void
  onPick: (s: Session) => void
}) {
  const [all, setAll] = useState(false)
  const time = timeKept(sessions)
  const leads = missByLead(sessions)
  const seeing = stepBias(sessions, 'seeing'), transparency = stepBias(sessions, 'transparency')
  const plan = planningText(bias)
  const list = all ? sessions : sessions.slice(0, FIRST)
  return (
    <section className="pc-section" aria-labelledby="record-h" data-tour="record">
      <div className="bf-work pc-work">
        <div>
          <div className="bf-section-head">
            <h2 id="record-h">{example ? 'What your record will show' : 'Your record here'}</h2>
            {sources.length > 1 && <Select showLabel label="Forecast" className="ws-source" value={source} onChange={(v) => onSource(v as SourceId)}>{sources.map((s) => <option key={s} value={s}>{sourceName(s)}</option>)}</Select>}
          </div>
          {example && <p className="ws-example"><b>Example with invented nights.</b> It disappears when you save your first one.</p>}
          <p className="ws-legend"><span><i className="ws-key-seen" aria-hidden />What you saw</span><span><i className="ws-key-tick" aria-hidden />What was forecast</span></p>
          <ul className="ws-nights">{list.map((s) => <Row key={keyOf(s)} s={s} onPick={example ? undefined : onPick} />)}</ul>
          <p className="ws-axis" aria-hidden><span>Clear</span><span>50%</span><span>Overcast</span></p>
          {sessions.length > FIRST && <button type="button" className="bf-link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${sessions.length} nights`}</button>}
        </div>
        <div className="bf-readout">
          <h3 className="pc-over">{example ? 'Example verdict' : 'The forecast here is'}</h3>
          <p className="bf-delta ws-verdict">{VERDICT[bias.verdict]}</p>
          <p className="bf-headline">{verdictText(bias, sourceName(source))} {plan}</p>
          <dl className="bf-sum">
            <div><dt>Nights scored</dt><dd>{bias.n}</dd></div>
            {bias.margin !== null && <div><dt>Average lean, 95% range</dt><dd>{bias.mean > 0 ? '+' : bias.mean < 0 ? '−' : ''}{Math.abs(bias.mean).toFixed(0)} ± {bias.margin.toFixed(0)}</dd></div>}
            {bias.saidClear.nights > 0 && <div><dt>Said clear, and it was</dt><dd>{bias.saidClear.right} of {bias.saidClear.nights}</dd></div>}
            {bias.saidCloudy.nights > 0 && <div><dt>Said cloudy, but usable</dt><dd>{bias.saidCloudy.usable} of {bias.saidCloudy.nights}</dd></div>}
            {time.out > 0 && <div><dt>Hours used of planned</dt><dd>{hoursOf(time.used)} of {hoursOf(time.planned)}</dd></div>}
          </dl>
          {!example && needsCloudyNights(sessions) && <p className="bf-help">Every night here had a decent forecast. Score a few cloudy ones too, even from the window. Otherwise you never learn how often the forecast keeps you in for nothing.</p>}
          {(leads || seeing || transparency) && (
            <div className="bf-block">
              <h3>Closer look</h3>
              <ul className="bf-findings">
                {leads && <li>Off by {leads.miss.map((m) => Math.round(m)).join(', ')} points when made 1, 2 and 3 days ahead, over {nightsText(leads.n)}.</li>}
                {seeing && <li>{Math.abs(seeing.mean) < 0.3 ? 'Seeing is forecast about right.' : `Seeing turns out ${steps(seeing.mean)} than forecast.`} <span className="ws-dim">{nightsText(seeing.n)}</span></li>}
                {transparency && <li>{Math.abs(transparency.mean) < 0.3 ? 'Transparency is forecast about right.' : `Transparency turns out ${steps(transparency.mean)} than forecast.`} <span className="ws-dim">{nightsText(transparency.n)}</span></li>}
              </ul>
            </div>
          )}
          {time.lost.length > 0 && (
            <div className="bf-block">
              <h3>What cuts your nights short</h3>
              <ul className="ws-lost">{time.lost.map((l) => <li key={l.id}><span>{l.label}</span><span className="bf-n">{nightsText(l.nights)}</span></li>)}</ul>
            </div>
          )}
          {!example && bias.n > 0 && bias.n < MIN_NIGHTS && <p className="bf-help">You can score nights from the past two months right away, as far as you remember them.</p>}
        </div>
      </div>
    </section>
  )
}
