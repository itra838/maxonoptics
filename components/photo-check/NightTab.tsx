'use client'
// A whole night at once: one point for each photo, and the names of those to leave out.
import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { CopyButton } from '@/components/backfocus/fields'
import { useCatalogue } from '@/components/store/client'
import { Suggestions } from '@/components/suite/Suggestions'
import { roundness } from '@/lib/photo-check/advice'
import { ask } from '@/lib/photo-check/client'
import { EXAMPLE_NIGHT } from '@/lib/photo-check/example-night'
import { FAULTS, MIN_GROUP, compareNight, eveningOf, nightCsv, type Frame, type Night, type Rated } from '@/lib/photo-check/night'
import { suggestPhoto } from '@/lib/suggest/photo'
import { Drop, Status, download, n0, nx, why, type Job } from './parts'

const MEASURES = [
  { id: 'fwhm', label: 'Star width', unit: 'px', get: (f: Frame) => f.fwhm, show: (v: number) => nx(v, 1) },
  { id: 'round', label: 'Roundness', unit: '%', get: (f: Frame) => (f.ecc === null ? null : roundness(f.ecc)), show: (v: number) => nx(v, 0) },
  { id: 'stars', label: 'Stars found', unit: '', get: (f: Frame) => f.stars, show: n0 },
  { id: 'sky', label: 'Sky background', unit: '% of full', get: (f: Frame) => f.sky, show: (v: number) => nx(v, 1) },
] as const

const hours = (sec: number) => (sec >= 5400 ? `${nx(sec / 3600, 1)} h` : sec >= 60 ? `${Math.round(sec / 60)} min` : `${Math.round(sec)} s`)
const clock = (f: Rated) => f.facts.startText?.slice(11, 16) ?? ''

function Chart({ m, frames, at, onAt }: { m: (typeof MEASURES)[number]; frames: Rated[]; at: number | null; onAt: (i: number | null) => void }) {
  const v = frames.map(m.get), known = v.filter((x) => x !== null)
  if (!known.length) return null
  const lo = Math.min(...known), hi = Math.max(...known), pad = (hi - lo || Math.abs(hi) || 1) * 0.12
  const x = (i: number) => ((i + 0.5) / frames.length) * 100, y = (q: number) => 100 - ((q - lo + pad) / (hi - lo + 2 * pad)) * 100
  const now = at === null ? null : v[at]
  return (
    <figure className="ph-chart">
      <figcaption><b>{m.label}</b><output>{now === null ? `${m.show(lo)} to ${m.show(hi)}` : m.show(now)} {m.unit}</output></figcaption>
      <div className="ph-plot" onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        onAt(Math.min(frames.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * frames.length))))
      }} onPointerLeave={() => onAt(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <path d={v.map((q, i) => (q === null ? '' : `${i && v[i - 1] !== null ? 'L' : 'M'}${x(i)} ${y(q)}`)).join('')} fill="none" stroke="var(--edge)" vectorEffect="non-scaling-stroke" />
        </svg>
        {v.map((q, i) => q !== null && <i key={i} data-bad={frames[i].faults.length ? '' : undefined} data-at={i === at ? '' : undefined} style={{ left: `${x(i)}%`, top: `${y(q)}%` }} />)}
      </div>
    </figure>
  )
}

function Result({ night: n, example, failed }: { night: Night; example: boolean; failed: string[] }) {
  const [at, setAt] = useState<number | null>(null)
  const [all, setAll] = useState(false)
  const items = useCatalogue(n.drift !== null)
  const bad = n.frames.filter((f) => f.faults.length)
  const kinds = [...new Set(bad.flatMap((f) => f.faults))]
  const first = n.frames.find((f) => f.facts.start !== null)?.facts.start ?? null
  const rows = all ? n.frames : bad
  const groups = new Set(n.frames.map((f) => f.group)).size
  if (!n.frames.length) return <p className="ph-lead pc-section">These files are flats, darks or bias photos. Choose the photos of the sky.</p>
  const judged = n.thin.length < groups
  return (
    <>
      <div className="bf-work pc-work">
        <div>
          <div className="bf-section-head"><h2>{example ? 'Example: one evening on Messier 37' : n.frames.length === 1 ? 'One photo so far' : `${n.frames.length} photos in order`}</h2><span className="ph-key"><i data-bad /> Leave out</span></div>
          <div className="ph-charts">{MEASURES.map((m) => <Chart key={m.id} m={m} frames={n.frames} at={at} onAt={setAt} />)}</div>
          <p className="bf-help ph-at" aria-live="off">{at === null ? 'Point at a chart to see which photo it is.' : `${n.frames[at].name}${clock(n.frames[at]) && `, ${clock(n.frames[at])}`}: ${n.frames[at].faults.map((f) => FAULTS[f].label.toLowerCase()).join(', ') || 'keep'}`}</p>
        </div>
        <div className="bf-readout">
          <h3 className="pc-over">Worth stacking</h3>
          <p className="bf-delta">{n.good}<span> of {n.frames.length} {n.frames.length === 1 ? 'photo' : 'photos'}</span></p>
          <p className="bf-headline" role="status">{!judged ? `Too few photos to compare. ${MIN_GROUP} or more with the same target, filter and exposure show what is normal.` : bad.length ? `${bad.length} stand out from the rest of the night.` : 'Nothing stands out. Keep them all.'}</p>
          <dl className="bf-sum">
            {n.exposureSec > 0 && <div data-total><dt>Good exposure time</dt><dd>{hours(n.goodSec)} of {hours(n.exposureSec)}</dd></div>}
            {kinds.map((k) => <div key={k}><dt>{FAULTS[k].label}</dt><dd>{bad.filter((f) => f.faults.includes(k)).length}</dd></div>)}
          </dl>
          {kinds.length > 0 && <div className="bf-block"><h3>Likely causes</h3><ul className="bf-findings">{kinds.map((k) => <li key={k}><b>{FAULTS[k].label}:</b> {FAULTS[k].why}</li>)}</ul></div>}
          {n.drift !== null && <p className="bf-help">Stars grew by {Math.round(n.drift)}% through the night, step by step. That is how focus moves as the air cools.</p>}
          {judged && n.thin.length > 0 && <p className="bf-help">Not compared, because there are fewer than {MIN_GROUP}: {n.thin.join('; ')}.</p>}
          {failed.length > 0 && <p className="bf-help ph-warn">{failed.length} could not be read: {failed.slice(0, 5).join(', ')}{failed.length > 5 && ' and more'}.</p>}
          {!example && first !== null && n.goodSec > 0 && <p className="bf-help">Did the forecast promise this night? <Link className="ws-link" href={`/tools/weather-scorecard?night=${eveningOf(first)}&hours=${(n.goodSec / 3600).toFixed(1)}#log`}>Score it in the weather scorecard</Link></p>}
          {example && <p className="bf-help">14 real photos by <a className="ws-link" href="https://doi.org/10.5281/zenodo.23896484" target="_blank" rel="noopener noreferrer">OriginStack</a>, CC BY 4.0, measured with this tool.</p>}
        </div>
      </div>
      {n.drift !== null && items && <Suggestions newTab list={suggestPhoto({ kind: 'drift', percent: n.drift }, items)} />}
      <section className="pc-section" aria-labelledby="list-h">
        <div className="bf-section-head"><h2 id="list-h">{all ? 'All photos' : 'Photos to leave out'}</h2><button type="button" className="bf-link" onClick={() => setAll(!all)}>{all ? 'Show only those to leave out' : 'Show all photos'}</button></div>
        {rows.length ? (
          <div className="bf-scroll ph-list" tabIndex={0} role="region" aria-label="List of photos">
            <table className="bf-table">
              <thead><tr><th scope="col">Photo</th><th scope="col">Verdict</th><th scope="col">Started</th><th scope="col">Width, px</th><th scope="col">Roundness</th><th scope="col">Stars</th><th scope="col">Sky</th></tr></thead>
              <tbody>{rows.map((f, i) => <tr key={i}><th scope="row">{f.name}</th><td data-bad={f.faults.length ? '' : undefined}>{f.faults.map((x) => FAULTS[x].label).join(', ') || 'Keep'}</td><td>{clock(f)}</td><td>{f.fwhm === null ? '' : nx(f.fwhm, 1)}</td><td>{f.ecc === null ? '' : `${Math.round(roundness(f.ecc))}%`}</td><td>{n0(f.stars)}</td><td>{nx(f.sky, 1)}%</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className="bf-help">None.</p>}
        <div className="bf-actions ws-lead">
          {bad.length > 0 && <CopyButton text={bad.map((f) => f.name).join('\n')}>Copy the names to leave out</CopyButton>}
          <button type="button" className="bf-btn" onClick={() => download('maxon-night.csv', 'text/csv', `\uFEFF${nightCsv(n)}`)}>Save as a spreadsheet</button>
        </div>
        <p className="bf-help">Nothing is deleted or moved. Look at the photos named here before you throw any away.</p>
      </section>
    </>
  )
}

export function NightTab() {
  const [job, setJob] = useState<Job<null>>({ state: 'idle' })
  const [got, setGot] = useState<{ frames: Frame[]; failed: string[]; example: boolean } | null>(null)
  const turn = useRef(0)
  const night = useMemo(() => got && compareNight(got.frames), [got])
  const busy = job.state === 'busy'
  const run = async (files: File[]) => {
    const mine = ++turn.current
    const frames: Frame[] = [], failed: string[] = []
    let reason = ''
    const from = performance.now()
    for (const [i, file] of files.entries()) {
      const left = i ? ((performance.now() - from) / i) * (files.length - i) : null
      setJob({ state: 'busy', what: `Measuring photo ${i + 1} of ${files.length}${left && left > 10000 ? `, about ${left > 90000 ? `${Math.round(left / 60000)} minutes` : `${Math.ceil(left / 10000) * 10} seconds`} left` : ''}` })
      try {
        frames.push(await ask('frame', { file }))
      } catch (e) {
        failed.push(file.name)
        reason ||= why(e)
      }
      if (mine !== turn.current) return
      // The charts fill in while the rest is measured.
      if (i % 5 === 4 || i === files.length - 1) setGot({ frames: [...frames], failed: [...failed], example: false })
    }
    setJob(frames.length ? { state: 'ready', data: null } : { state: 'failed', why: reason })
    if (!frames.length) setGot(null)
  }
  return (
    <>
      <Drop label="Open a night’s photos" multiple busy={busy} help="Choose all photos of one night at once. They are measured one after another, a few seconds each for large cameras."
        onFiles={(f) => void run(f)}>
        <button type="button" className="bf-btn" disabled={busy} onClick={() => { setJob({ state: 'idle' }); setGot({ frames: EXAMPLE_NIGHT, failed: [], example: true }) }}>Try an example</button>
        {busy && <button type="button" className="bf-btn" onClick={() => { turn.current++; setJob({ state: 'idle' }) }}>Stop</button>}
      </Drop>
      <Status job={job} />
      {night && got && <Result night={night} example={got.example} failed={got.failed} />}
    </>
  )
}
