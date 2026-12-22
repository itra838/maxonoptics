import { compareHolder, type OpticalTrain, type RingStack, type TrainAnalysis } from '@/lib/astronomy/backfocus'
import { CATALOG } from '@/lib/backfocus/catalog'
import { fixed, signed } from '@/lib/backfocus/records'

export function ringText(stack: RingStack): string {
  const count = new Map<number, number>()
  for (const p of stack.pieces) count.set(p, (count.get(p) ?? 0) + 1)
  return [...count].map(([size, n]) => (n > 1 ? `${n} × ${size}` : `${size}`)).join(' + ')
}

const SCALE = [-1.5, -1.25, -1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1, 1.25, 1.5]
const BRACKETS = [0.25, 0.5, 1]

/** ±1.5 mm around the required plane. The slider is the sensor. */
function Vernier({ deltaMm }: { deltaMm: number | null }) {
  const at = (mm: number) => 50 + (mm / 1.5) * 46
  const off = deltaMm !== null && Math.abs(deltaMm) > 1.5
  const shown = Math.max(-1.58, Math.min(1.58, deltaMm ?? 0))
  return (
    <div className="bf-vernier" aria-hidden>
      <svg width="100%" height="58">
        <line x1={`${at(-1.5)}%`} x2={`${at(1.5)}%`} y1="30" y2="30" />
        {SCALE.map((t) => (
          <line key={t} x1={`${at(t)}%`} x2={`${at(t)}%`} y1="30" y2={t === 0 ? 8 : BRACKETS.includes(Math.abs(t)) ? 18 : 24} className={t === 0 ? 'zero' : undefined} />
        ))}
        {[-1, -0.5, 0, 0.5, 1].map((t) => <text key={t} x={`${at(t)}%`} y="52" textAnchor="middle">{t === 0 ? '0' : signed(t, 1)}</text>)}
      </svg>
      {deltaMm !== null && (
        <div className="bf-vernier-slide" style={{ transform: `translateX(${(at(shown) - 50).toFixed(3)}%)` }}>
          <span data-off={off ? (deltaMm > 0 ? 'right' : 'left') : undefined} />
        </div>
      )}
    </div>
  )
}

function headline(a: TrainAnalysis): string {
  if (a.deltaMm === null) return 'The difference is unknown until every length is filled in.'
  if (a.correction.action === 'none') return 'On the calculated plane. Confirm it on corner stars.'
  const amount = `${fixed(Math.abs(a.deltaMm))} mm`
  if (a.withinTolerance) return `${amount} too ${a.deltaMm < 0 ? 'short' : 'long'}, which is inside the maker’s tolerance. Shoot it as built and judge the corners.`
  return a.deltaMm < 0 ? `Too short. Add ${amount} between the corrector and the sensor.` : `Too long. Remove ${amount} between the corrector and the sensor.`
}

/** What a suggested stack still leaves, seen from the train: + long, − short */
const leftover = (s: RingStack) => (Math.abs(s.residualMm) >= 0.005 ? ` That leaves ${signed(-s.residualMm)} mm.` : '')

function Shims({ a }: { a: TrainAnalysis }) {
  const c = a.correction
  switch (c.action) {
    case 'unknown':
      return <p>Fill in the missing lengths to get a ring stack.</p>
    case 'none':
      return <p>No rings needed. The difference is under half the thinnest shim.</p>
    case 'add':
      return (
        <>
          <p className="bf-rings">{ringText(c.stack)}<span> mm</span></p>
          <p>{a.withinTolerance ? 'Optional: these rings reach the exact figure.' : 'Add these rings.'}{leftover(c.stack)}</p>
        </>
      )
    case 'rebuild':
      return (
        <>
          <p className="bf-rings">{ringText(c.stack) || '0'}<span> mm</span></p>
          <p>Your spacers and shims total {fixed(c.spacersNowMm)} mm. Rebuild them to {fixed(c.spacersTargetMm)} mm with these rings.{leftover(c.stack)}</p>
        </>
      )
    case 'impossible':
      return <p>Spacers cannot fix this. With every spacer and shim removed, the train is still {fixed(c.overrunMm)} mm too long. Use a thinner part.</p>
  }
}

/** On narrow screens the full readout sits below the builder, so the answer follows the user while they edit. */
export function NowBar({ analysis: a }: { analysis: TrainAnalysis }) {
  const c = a.correction
  const next = c.action === 'add' ? `add ${ringText(c.stack)}` : c.action === 'rebuild' ? `respace to ${ringText(c.stack) || '0'}` : c.action === 'impossible' ? 'needs a thinner part' : c.action === 'none' ? 'on the plane' : 'lengths missing'
  return (
    <p className="bf-now" aria-hidden>
      <span>Difference <b>{a.deltaMm === null ? 'unknown' : `${signed(a.deltaMm)} mm`}</b></span>
      <span>{a.withinTolerance && c.action !== 'none' ? 'inside tolerance' : next}</span>
    </p>
  )
}

/** Wheels and drawers in the catalog, one row per distinct length and source */
const HOLDERS = CATALOG.parts
  .filter((p) => p.kind === 'wheel' || p.kind === 'drawer')
  .filter((p, i, all) => all.findIndex((x) => x.kind === p.kind && x.url === p.url && x.optical_path_length_mm === p.optical_path_length_mm) === i)

function HolderVariance({ train }: { train: OpticalTrain }) {
  const holder = train.parts.find((p) => p.kind === 'wheel' || p.kind === 'drawer')
  if (!holder) return null
  return (
    <div className="bf-block">
      <h3>Wheel or drawer</h3>
      <table className="bf-table">
        <caption className="sr-only">What happens if {holder.name} is replaced</caption>
        <thead>
          <tr><th scope="col">In place of yours</th><th scope="col">Length</th><th scope="col">Difference</th></tr>
        </thead>
        <tbody>
          {HOLDERS.filter((o) => !holder.name.startsWith(o.name)).map((o) => {
            const r = compareHolder(train, holder.uid, o.optical_path_length_mm)
            return (
              <tr key={o.id}>
                <th scope="row">{o.name}</th>
                <td>{r.changeMm === null ? 'unknown' : signed(r.changeMm)}</td>
                <td>{r.deltaMm === null ? 'unknown' : signed(r.deltaMm)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function Readout({ train, analysis: a }: { train: OpticalTrain; analysis: TrainAnalysis }) {
  const val = (x: number | null) => (x === null ? 'unknown' : fixed(x))
  const tolerance = train.corrector.toleranceMm
  const clean = a.findings.length === 0 && a.unverified.length === 0
  return (
    <section className="bf-readout" aria-labelledby="readout-h">
      <h2 id="readout-h">Difference</h2>
      <p className="bf-delta" data-unknown={a.deltaMm === null || undefined}>{a.deltaMm === null ? 'Unknown' : <>{signed(a.deltaMm)}<span> mm</span></>}</p>
      <p className="bf-headline" role="status">{headline(a)}</p>
      <Vernier deltaMm={a.deltaMm} />
      {tolerance !== null && a.withinTolerance !== null && <p className="bf-help">{a.withinTolerance ? 'Inside' : 'Outside'} the maker’s ±{tolerance} mm.</p>}

      <dl className="bf-sum">
        <div><dt>Nominal working distance</dt><dd>{val(a.nominalMm)}</dd></div>
        {a.seatOffsetMm !== 0 && <div><dt>Seat offset</dt><dd>{signed(-a.seatOffsetMm)}</dd></div>}
        <div><dt>Glass shift, {train.method === 'exact' ? <><i>t</i>(<i>n</i> − 1)/<i>n</i></> : <><i>t</i>/3</>}</dt><dd>{signed(a.glassShiftMm)}</dd></div>
        <div data-total><dt>Required length</dt><dd>{val(a.requiredMm)}</dd></div>
        <div data-total><dt>Assembled length</dt><dd>{val(a.assembledMm)}</dd></div>
        {a.assembledMm === null && <div><dt>Known parts only</dt><dd>{fixed(a.knownLengthMm)}</dd></div>}
        {a.discrepancies.length > 0 && <div><dt>Caliper against spec, all parts</dt><dd>{signed(a.discrepancyTotalMm)}</dd></div>}
      </dl>

      <div className="bf-block">
        <h3>Ring stack</h3>
        <Shims a={a} />
      </div>

      <div className="bf-block">
        <h3>Checks</h3>
        {clean ? <p>Threads meet, glass is placed correctly, and every length is confirmed.</p> : (
          <ul className="bf-findings">
            {a.findings.map((f) => <li key={`${f.code}${f.uid ?? ''}`} data-severity={f.severity}>{f.text}</li>)}
            {a.unverified.length > 0 && (
              <li data-severity="note"><span className="bf-unverified">[UNVERIFIED]</span> {a.unverified.length} of {train.parts.length + 1} lengths. Measure the parts to settle them.</li>
            )}
          </ul>
        )}
      </div>
      <HolderVariance train={train} />
    </section>
  )
}
