'use client'
// What the user takes away: tuning matrix, receipt, citation, ledger and the printed field sheet.
import { useState } from 'react'
import { bracketMatrix, decomposeSpacing, effectiveLength, type OpticalTrain, type TrainAnalysis } from '@/lib/astronomy/backfocus'
import { CATALOG } from '@/lib/backfocus/catalog'
import { TOOL_TITLE, TUNING_NOTE, bibtex, citation, fixed, forumReceipt, ledger, signed } from '@/lib/backfocus/records'
import { CopyButton, Unverified } from './fields'
import { ringText } from './Readout'

interface Props {
  train: OpticalTrain
  analysis: TrainAnalysis
}

function changeText(changeMm: number | null): string {
  if (changeMm === null) return 'unknown'
  if (Math.abs(changeMm) < 0.05) return 'as built'
  const rings = ringText(decomposeSpacing(Math.abs(changeMm)))
  return changeMm > 0 ? `add ${rings}` : `remove ${rings}`
}

function TuningTable({ analysis, blanks }: { analysis: TrainAnalysis; blanks?: boolean }) {
  if (analysis.requiredMm === null) return <p>Enter the corrector’s working distance and the glass thickness to get test brackets.</p>
  return (
    <table className="bf-table bf-tuning">
      <caption className="sr-only">Test spacings around the required length, in millimeters</caption>
      <thead>
        <tr>
          <th scope="col">Bracket</th><th scope="col">Train length</th><th scope="col">From now</th><th scope="col">Nearest rings</th>
          {blanks && <><th scope="col">Corners</th><th scope="col">HFR or note</th></>}
        </tr>
      </thead>
      <tbody>
        {bracketMatrix(analysis.requiredMm, analysis.assembledMm).map((r) => (
          <tr key={r.offsetMm} data-nominal={r.offsetMm === 0 || undefined}>
            <th scope="row">{r.offsetMm === 0 ? 'Required' : signed(r.offsetMm)}</th>
            <td>{fixed(r.targetMm)}</td>
            <td>{r.changeMm === null ? 'unknown' : signed(r.changeMm)}</td>
            <td>{changeText(r.changeMm)}</td>
            {blanks && <><td className="blank" /><td className="blank" /></>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function FieldTuning({ analysis }: Pick<Props, 'analysis'>) {
  return (
    <section className="bf-tune" aria-labelledby="tune-h">
      <div className="bf-section-head">
        <h2 id="tune-h">Field tuning</h2>
        <button type="button" className="bf-btn" onClick={() => window.print()}>Print field sheet</button>
      </div>
      <div className="bf-tune-grid">
        <div className="bf-scroll"><TuningTable analysis={analysis} /></div>
        <div className="bf-prose">
          <h3>Is it really spacing?</h3>
          <p>{TUNING_NOTE.spacing}</p>
          <p>{TUNING_NOTE.other}</p>
          <p>{TUNING_NOTE.test}</p>
        </div>
      </div>
    </section>
  )
}

export function RecordDesk({ train, analysis, url, today }: Props & { url: string; today: string }) {
  const [format, setFormat] = useState<'markdown' | 'plain'>('markdown')
  const [cite, setCite] = useState<'text' | 'bibtex'>('text')
  const receipt = forumReceipt(train, analysis, url, format)
  const citeText = cite === 'text' ? citation(url, today) : bibtex(analysis, url, today)
  const entries = ledger(train, analysis)
  const settled = entries.filter((e) => e.verified)
  const open = entries.filter((e) => !e.verified)
  const tab = <T extends string>(value: T, now: T, set: (v: T) => void, label: string) => (
    <button type="button" className="bf-toggle" aria-pressed={value === now} onClick={() => set(value)}>{label}</button>
  )
  return (
    <section className="bf-paper" aria-labelledby="record-h">
      <div className="bf-wrap">
        <div className="bf-section-head">
          <h2 id="record-h">Record</h2>
          <CopyButton primary text={url}>Copy permalink</CopyButton>
        </div>
        <p className="bf-permalink bf-n" tabIndex={0} role="group" aria-label="Permalink">{url}</p>

        <div className="bf-paper-grid">
          <div>
            <div className="bf-doc-head">
              <h3>Forum receipt</h3>
              <div role="group" aria-label="Receipt format">{tab('markdown', format, setFormat, 'Markdown')}{tab('plain', format, setFormat, 'Plain text')}</div>
              <CopyButton text={receipt}>Copy receipt</CopyButton>
            </div>
            <pre className="bf-doc" tabIndex={0} aria-label="Receipt text">{receipt}</pre>
          </div>
          <div>
            <div className="bf-doc-head">
              <h3>Citation</h3>
              <div role="group" aria-label="Citation format">{tab('text', cite, setCite, 'Text')}{tab('bibtex', cite, setCite, 'BibTeX')}</div>
              <CopyButton text={citeText}>Copy citation</CopyButton>
            </div>
            <pre className="bf-doc bf-doc-short" tabIndex={0} aria-label="Citation text">{citeText}</pre>

            <h3 className="bf-ledger-h">Assumptions ledger</h3>
            <div className="bf-ledger">
              <div>
                <h4>Verified <span className="bf-n">{settled.length}</span></h4>
                {settled.length === 0 && <p>Nothing yet. Measure a part to start this list.</p>}
                <ul>{settled.map((e) => <li key={e.claim}>{e.claim}<span>{e.basis}</span></li>)}</ul>
              </div>
              <div>
                <h4><Unverified /> <span className="bf-n">{open.length}</span></h4>
                {open.length === 0 && <p>Nothing outstanding.</p>}
                <ul>{open.map((e) => <li key={e.claim}>{e.claim}<span>{e.basis}</span></li>)}</ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** Print only. Black on white by design: red ink disappears under a red lamp. */
export function FieldSheet({ train, analysis: a, url, today }: Props & { url: string; today: string }) {
  return (
    <div className="bf-sheet" aria-hidden>
      <header>
        <span className="bf-wordmark" />
        <span>Field tuning sheet, {today}</span>
      </header>
      <h1>{train.corrector.name}</h1>
      <p className="bf-sheet-sum">
        Required <b>{a.requiredMm === null ? 'unknown' : `${fixed(a.requiredMm)} mm`}</b>
        <span>Assembled <b>{a.assembledMm === null ? 'unknown' : `${fixed(a.assembledMm)} mm`}</b></span>
        <span>Difference <b>{a.deltaMm === null ? 'unknown' : `${signed(a.deltaMm)} mm`}</b></span>
      </p>
      <table className="bf-table">
        <thead><tr><th>Part, corrector to sensor</th><th>Length used</th><th>Basis</th></tr></thead>
        <tbody>
          {train.parts.map((p) => {
            const l = effectiveLength(p, train.basis)
            const caliper = train.basis === 'measured' && p.measuredMm !== null
            return <tr key={p.uid}><th>{p.name}</th><td>{l === null ? '' : fixed(l)}</td><td>{caliper ? 'caliper' : a.unverified.includes(p.uid) ? '[UNVERIFIED]' : 'published'}</td></tr>
          })}
          {train.glass.filter((g) => g.enabled).map((g) => (
            <tr key={g.uid}><th>Glass: {g.name}</th><td>{g.thicknessMm === null ? '' : fixed(g.thicknessMm)}</td><td>{g.host === 'ahead' ? 'ahead, no shift' : `shift ${signed(a.glassShifts.find((x) => x.uid === g.uid)?.shiftMm ?? 0)}`}</td></tr>
          ))}
        </tbody>
      </table>
      <TuningTable analysis={a} blanks />
      <div className="bf-sheet-notes"><p>{TUNING_NOTE.spacing}</p><p>{TUNING_NOTE.other}</p><p>{TUNING_NOTE.test}</p></div>
      <div className="bf-sheet-lines"><span>Site and date</span><span>Temperature</span><span>Spacing kept</span></div>
      <footer>{TOOL_TITLE}, catalog revision {CATALOG.revision}<br />{url}</footer>
    </div>
  )
}
