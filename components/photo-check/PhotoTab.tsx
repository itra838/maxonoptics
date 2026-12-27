'use client'
// One photo: how sharp, how round, how even, and what the file says about itself.
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { CopyButton, Drawer } from '@/components/backfocus/fields'
import { Suggestions } from '@/components/suite/Suggestions'
import { useCatalogue } from '@/components/store/client'
import { cornersOf, gapsOf, readPhoto, roundness } from '@/lib/photo-check/advice'
import { ask } from '@/lib/photo-check/client'
import { MIN_IN_ZONE } from '@/lib/photo-check/corners'
import { decText, frameLink, raText, rememberPhoto } from '@/lib/photo-check/position'
import type { Report } from '@/lib/photo-check/report'
import { SKY_FRAME_READY } from '@/lib/photo-check/links'
import type { StarView } from '@/lib/photo-check/worker'
import { suggestPhoto, type BareTube } from '@/lib/suggest/photo'
import { Drop, PictureView, Status, n0, nx, sample, why, type Job } from './parts'
import { SkySection } from './SkySection'

const ZONES = ['Top left', 'Top', 'Top right', 'Left', 'Middle', 'Right', 'Bottom left', 'Bottom', 'Bottom right']
const HUES: Record<string, string> = { Red: '#ff8f8f', Green: '#8fe0a8', Blue: '#8fb2ff', Gray: '#b3bed9' }

interface Open { file: File; report: Report; brighten: boolean; example: boolean }

function Histogram({ r }: { r: Report }) {
  // Counts differ by a million times, so their height is drawn on a log scale.
  const top = Math.max(...r.histogram.flatMap((h) => h.bins.map((b) => Math.log10(b + 1)))) || 1
  return (
    <figure className="ph-histo">
      <svg viewBox="0 0 128 40" preserveAspectRatio="none" role="img" aria-label="Histogram: how many pixels have each brightness, from black on the left to full on the right">
        {r.histogram.map((h) => <path key={h.name} fill="none" stroke={HUES[h.name]} vectorEffect="non-scaling-stroke" d={`M${h.bins.map((b, i) => `${i + 0.5} ${(40 - (38 * Math.log10(b + 1)) / top).toFixed(2)}`).join('L')}`} />)}
      </svg>
      <figcaption><span>Black</span><span>Full</span></figcaption>
    </figure>
  )
}

function Corners({ r }: { r: Report }) {
  const sizes = r.corners.zones.map((z) => z.fwhm).filter((v) => v !== null)
  const lo = Math.min(...sizes)
  return (
    <section className="pc-section" aria-labelledby="corners-h" data-tour="corners">
      <div className="bf-section-head"><h2 id="corners-h">Corners and middle, side by side</h2></div>
      <p className="bf-help">Nine pieces of the photo at full size. The numbers use every star in that ninth of the picture.</p>
      <ol className="ph-crops">
        {r.crops.map((c, i) => {
          const z = r.corners.zones[i]
          return (
            <li key={i}>
              <PictureView picture={c} width={c.width} height={c.height} label={`${ZONES[i]} of the photo at full size`} />
              <p>{z.fwhm === null ? <span>{z.count < MIN_IN_ZONE ? 'Too few stars' : ''}</span> : <><b>{nx(z.fwhm, 1)} px</b> <span>{z.fwhm < lo * 1.02 ? 'sharpest' : `+${Math.round(100 * (z.fwhm / lo - 1))}%`}</span></>}</p>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Position({ r, example }: { r: Report; example: boolean }) {
  const p = r.position
  useEffect(() => {
    if (p && !example) rememberPhoto(p, r.facts.target ?? r.name)
  }, [p, example, r])
  if (!p) return null
  const link = SKY_FRAME_READY ? frameLink(p, r.facts.target) : null
  const ra = raText(p.raDeg), dec = decText(p.decDeg)
  return (
    <section className="pc-section" aria-labelledby="where-h">
      <div className="bf-section-head"><h2 id="where-h">Where it points</h2></div>
      <div className="ph-two">
        <dl className="bf-sum">
          {r.facts.target && <div><dt>Target</dt><dd>{r.facts.target}</dd></div>}
          <div><dt>Middle of the photo, J2000</dt><dd>{ra}, {dec}</dd></div>
          {p.widthDeg !== null && p.heightDeg !== null && <div><dt>Field</dt><dd>{nx(p.widthDeg, 2)}° × {nx(p.heightDeg, 2)}°</dd></div>}
          {p.paDeg !== null && <div><dt>Camera angle, north through east</dt><dd>{nx(p.paDeg, 1)}°</dd></div>}
        </dl>
        <div>
          <p className="ph-lead">{p.source === 'solved' ? 'The file holds a full position, so you can return to the same framing another night. When you plan your next target in Sky Explorer, it tells you how far to turn the camera from here.' : `The file only holds where the telescope said it pointed, which can be off by a good part of the field.${p.paDeg === null ? ' The camera angle is not in it.' : ''}`}</p>
          <div className="bf-actions ws-lead">
            {link && <Link href={link} className="bf-btn">Frame it again in Sky Explorer</Link>}
            <CopyButton text={`${r.facts.target ? `${r.facts.target}: ` : ''}RA ${ra}, Dec ${dec}${p.paDeg !== null ? `, angle ${nx(p.paDeg, 1)}°` : ''} (J2000)`}>Copy position</CopyButton>
          </div>
        </div>
      </div>
    </section>
  )
}

function Result({ open, busy, onBrighten }: { open: Open; busy: boolean; onBrighten: (b: boolean) => void }) {
  const { file, report: r, brighten } = open
  const [marks, setMarks] = useState(false)
  const [loupe, setLoupe] = useState<StarView | null>(null)
  const [tube, setTube] = useState<BareTube | 'fine' | ''>('')
  // The example isn't the reader's gear, so it asks for nothing.
  const gaps = open.example ? [] : gapsOf(r), corner = open.example ? null : cornersOf(r)
  const v = readPhoto(r), items = useCatalogue(gaps.length > 0 || corner !== null), f = r.facts, s = r.stars
  if (corner !== null && tube && tube !== 'fine') gaps.push({ kind: 'corners', percent: corner, tube })
  const help = items ? gaps.flatMap((g) => suggestPhoto(g, items)).slice(0, 2) : []
  const stroke = r.width / 600
  const finished = r.format === 'PNG' || r.format === 'JPG'
  return (
    <>
      <div className="bf-work pc-work">
        <div>
          <div className="bf-section-head"><h2 className="ph-name">{r.name}</h2></div>
          <PictureView picture={r.picture} width={r.width} height={r.height} label={`The photo ${r.name}${brighten ? ', brightened' : ''}`} onPick={(x, y) => {
            const half = Math.min(90, Math.floor(r.width / 2) - 1, Math.floor(r.height / 2) - 1)
            void ask('loupe', { file, brighten, x: Math.min(r.width - half, Math.max(half, x)), y: Math.min(r.height - half, Math.max(half, y)), r: half, size: 2 * half + 1 }).then(setLoupe, () => {})
          }}>
            {marks && r.marks.map((m, i) => <circle key={i} cx={m.x} cy={m.y} r={Math.max(m.fwhm * 1.5, stroke * 4)} fill="none" stroke="#8fb2ff" strokeWidth={stroke} />)}
            {loupe && <rect x={loupe.x - loupe.r} y={loupe.y - loupe.r} width={2 * loupe.r} height={2 * loupe.r} fill="none" stroke="#fff" strokeWidth={stroke} />}
          </PictureView>
          <div className="ph-tools">
            <label className="bf-check"><input type="checkbox" checked={brighten} disabled={busy} onChange={(e) => onBrighten(e.target.checked)} /> Brighten</label>
            <label className="bf-check"><input type="checkbox" checked={marks} onChange={(e) => setMarks(e.target.checked)} /> Mark measured stars</label>
            <span className="bf-help">Click the photo to see that spot at full size.</span>
          </div>
          {loupe && (
            <div className="ph-loupe">
              <PictureView picture={loupe.picture} width={2 * loupe.r + 1} height={2 * loupe.r + 1} label="The chosen spot, enlarged" />
              <p className="bf-help">Enlarged. Each side is {2 * loupe.r + 1} pixels of your photo. <button type="button" className="bf-link" onClick={() => setLoupe(null)}>Close</button></p>
            </div>
          )}
        </div>
        <div className="bf-readout" data-tour="verdict">
          <h3 className="pc-over">{open.example ? 'Example photo' : 'What the stars say'}</h3>
          <p className="ph-verdict" role="status">{v.headline}</p>
          <ul className="bf-findings ph-findings">{v.list.map((a) => <li key={a.text} data-severity={a.warn ? 'warn' : undefined}>{a.text} {a.href && <Link href={a.href} className="ws-link">{a.link}</Link>}</li>)}</ul>
          <dl className="bf-sum">
            <div><dt>Stars found</dt><dd>{n0(s.count)}</dd></div>
            {s.fwhm !== null && <div><dt>Star width (FWHM)</dt><dd>{nx(s.fwhm, 1)} px{s.arcsec !== null && `, ${nx(s.arcsec, 1)}″`}</dd></div>}
            {s.hfr !== null && <div><dt>Half-flux radius (HFR)</dt><dd>{nx(s.hfr, 2)} px</dd></div>}
            {s.ecc !== null && <div><dt>Roundness</dt><dd>{Math.round(roundness(s.ecc))}%</dd></div>}
            <div><dt>Burnt-out stars</dt><dd>{n0(s.saturated)}</dd></div>
          </dl>
          {finished && <p className="bf-help">This looks like a finished picture. Brightening and sharpening change star size, so compare it only with itself. Untouched FITS or XISF files give true numbers.</p>}
          {open.example && <p className="bf-help">Star cluster Messier 37 by <a className="ws-link" href="https://doi.org/10.5281/zenodo.23896484" target="_blank" rel="noopener noreferrer">OriginStack</a>, <a className="ws-link" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Saved here with fewer brightness steps.</p>}
        </div>
      </div>
      {corner !== null && (
        <div className="ph-ask">
          <label htmlFor="ph-tube">What did you take this through?</label>
          <select id="ph-tube" value={tube} onChange={(e) => setTube(e.target.value as BareTube | 'fine' | '')}>
            <option value="">Choose to see what helps the corners</option>
            <option value="refractor">A refractor, with no flattener</option>
            <option value="newtonian">A Newtonian, with no coma corrector</option>
            <option value="sct">A Schmidt-Cassegrain, with no corrector</option>
            <option value="fine">A flattener or corrector was fitted</option>
          </select>
          {tube === 'fine' && <p role="status">Then you have the part already, and the distance to the camera is what to change. <Link href="/tools/backfocus" className="ws-link">Work it out in Backfocus</Link></p>}
        </div>
      )}
      <Suggestions newTab list={help} />
      {s.fwhm !== null && <Corners r={r} />}
      <SkySection key={r.name} report={r} />
      <Position example={open.example} r={r} />
      <section className="pc-section" aria-labelledby="light-h">
        <div className="bf-section-head"><h2 id="light-h">Light and numbers</h2></div>
        <div className="ph-two">
          <Histogram r={r} />
          <div className="bf-scroll">
            <table className="bf-table">
              <thead><tr><th scope="col">{r.white === 1 ? 'Of 1' : `Counts, of ${n0(r.white)}`}</th><th scope="col">Median</th><th scope="col">Mean</th><th scope="col">Spread</th><th scope="col">Lowest</th><th scope="col">Highest</th><th scope="col">Full</th></tr></thead>
              <tbody>{r.stats.map((c) => {
                const t = (x: number) => (r.white === 1 ? nx(x, 4) : n0(x))
                return <tr key={c.name}><th scope="row"><i className="ph-dot" style={{ background: HUES[c.name] }} />{c.name}</th><td>{t(c.median)}</td><td>{t(c.mean)}</td><td>{t(c.deviation)}</td><td>{t(c.min)}</td><td>{t(c.max)}</td><td>{c.clippedPercent && c.clippedPercent < 0.01 ? '<0.01' : nx(c.clippedPercent, 2)}%</td></tr>
              })}</tbody>
            </table>
          </div>
        </div>
      </section>
      <div className="pc-drawers">
        <Drawer title="What the file says" hint={`${r.format}, ${r.width} × ${r.height} pixels${f.exposureSec ? `, ${nx(f.exposureSec, f.exposureSec < 1 ? 3 : 0)} s` : ''}`}>
          {r.notes.length ? <dl className="ph-notes">{r.notes.map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl> : <p>PNG and JPG files do not carry the notes a camera program writes.</p>}
        </Drawer>
      </div>
    </>
  )
}

export function PhotoTab() {
  const [job, setJob] = useState<Job<Open>>({ state: 'idle' })
  const [shown, setShown] = useState<Open | null>(null)
  const turn = useRef(0)
  const open = async (get: () => Promise<File>, brighten: boolean | null, example: boolean, what: string) => {
    const mine = ++turn.current
    setJob({ state: 'busy', what })
    try {
      const f = await get()
      const data = { ...(await ask('open', { file: f, brighten })), file: f, example }
      if (mine !== turn.current) return
      setShown(data)
      setJob({ state: 'ready', data })
    } catch (e) {
      if (mine === turn.current) setJob({ state: 'failed', why: why(e) })
    }
  }
  const busy = job.state === 'busy'
  return (
    <>
      <div data-tour="open">
        <Drop label="Open a photo" busy={busy} help="FITS, XISF, PNG or JPG. Untouched files from the camera tell the most. You can also drop a file here."
          onFiles={([f]) => void open(async () => f, null, false, `Measuring ${f.name}`)}>
          <button type="button" className="bf-btn" disabled={busy} onClick={() => void open(() => sample('m37-origin.fits.fz'), null, true, 'Loading the example, about 6 MB')}>Try an example</button>
        </Drop>
        <Status job={job} />
      </div>
      {shown && <div aria-busy={busy} className="ph-result"><Result key={shown.report.name} open={shown} busy={busy} onBrighten={(b) => void open(async () => shown.file, b, shown.example, 'Redrawing')} /></div>}
    </>
  )
}
