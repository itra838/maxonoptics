'use client'
// Test brackets on screen, and the printed field sheet.
import { bracketMatrix, effectiveLength, spacingChange, type OpticalTrain, type TrainAnalysis } from '@/lib/astronomy/backfocus'
import { CATALOG } from '@/lib/backfocus/catalog'
import { TOOL_TITLE, TUNING_NOTE, fixed, signed } from '@/lib/backfocus/records'
import { CopyButton } from './fields'
import { ringText } from './Readout'

interface Props {
  train: OpticalTrain
  analysis: TrainAnalysis
}

function changeText(train: OpticalTrain, changeMm: number | null): string {
  if (changeMm === null) return 'unknown'
  const c = spacingChange(train, changeMm)
  switch (c.action) {
    case 'add':
      return `add ${ringText(c.stack)}`
    case 'rebuild':
      return c.stack.pieces.length ? `respace to ${ringText(c.stack)}` : 'remove all spacers'
    case 'impossible':
      return 'needs a thinner part'
    default:
      return 'as built'
  }
}

function TuningTable({ train, analysis, blanks }: Props & { blanks?: boolean }) {
  if (analysis.requiredMm === null) return <p>Enter the corrector’s working distance and the glass thickness to get test brackets.</p>
  return (
    <table className="bf-table bf-tuning">
      <caption className="sr-only">Test spacings around the required length, in millimeters</caption>
      <thead>
        <tr>
          <th scope="col">Bracket</th><th scope="col">Train length</th><th scope="col">From now</th><th scope="col">What to fit</th>
          {blanks && <><th scope="col">Corners</th><th scope="col">HFR or note</th></>}
        </tr>
      </thead>
      <tbody>
        {bracketMatrix(analysis.requiredMm, analysis.assembledMm).map((r) => (
          <tr key={r.offsetMm} data-nominal={r.offsetMm === 0 || undefined}>
            <th scope="row">{r.offsetMm === 0 ? 'Required' : signed(r.offsetMm)}</th>
            <td>{fixed(r.targetMm)}</td>
            <td>{r.changeMm === null ? 'unknown' : signed(r.changeMm)}</td>
            <td>{changeText(train, r.changeMm)}</td>
            {blanks && <><td className="blank" /><td className="blank" /></>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function FieldTuning({ train, analysis, url }: Props & { url: string }) {
  return (
    <section className="bf-tune" data-tour="tuning" aria-labelledby="tune-h">
      <div className="bf-section-head">
        <h2 id="tune-h">Field tuning</h2>
        <div className="bf-actions">
          <CopyButton text={url}>Copy link to this train</CopyButton>
          <button type="button" className="bf-btn" onClick={() => window.print()}>Print field sheet</button>
        </div>
      </div>
      <div className="bf-tune-grid">
        <div className="bf-scroll"><TuningTable train={train} analysis={analysis} /></div>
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

/** Print only. Black on white by design: red ink disappears under a red lamp. */
export function FieldSheet({ train, analysis: a, today }: Props & { today: string }) {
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
      <TuningTable train={train} analysis={a} blanks />
      <div className="bf-sheet-notes"><p>{TUNING_NOTE.spacing}</p><p>{TUNING_NOTE.other}</p><p>{TUNING_NOTE.test}</p></div>
      <div className="bf-sheet-lines"><span>Site and date</span><span>Temperature</span><span>Spacing kept</span></div>
      <footer>{TOOL_TITLE}, catalog revision {CATALOG.revision}</footer>
    </div>
  )
}
