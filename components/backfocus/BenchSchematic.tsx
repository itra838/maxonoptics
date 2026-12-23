// The train in section along one optical axis. The axial direction is to scale; heights are not.
// Every x is a percentage, so the drawing needs no measuring and renders the same on the server.
import { effectiveLength, type OpticalTrain, type PartKind, type TrainAnalysis } from '@/lib/astronomy/backfocus'
import { fixed, signed } from '@/lib/backfocus/records'

const AXIS = 148
const BORE = 27
/** Outer half-heights above and below the axis, in px */
const OUTER: Record<PartKind, [number, number]> = {
  spacer: [40, 40], adapter: [42, 42], shim: [46, 46], tilt: [54, 54], oag: [58, 48], rotator: [60, 60], wheel: [50, 92], drawer: [56, 56], camera: [66, 66],
}
export const letter = (i: number) => String.fromCharCode(65 + i)

interface Body {
  uid: string
  kind: PartKind
  from: number
  len: number
  missing: boolean
  level: number
}

/** Lay the parts end to end, and lift any label that would touch its neighbour. */
function layOut(train: OpticalTrain, toPct: (mm: number) => number): Body[] {
  const lanes = [-Infinity, -Infinity, -Infinity]
  const out: Body[] = []
  let from = 0
  for (const p of train.parts) {
    const known = effectiveLength(p, train.basis)
    const len = known ?? 0
    const mid = toPct(from + len / 2)
    const level = Math.max(0, lanes.findIndex((edge) => mid - edge >= 6.5))
    lanes[level] = mid
    out.push({ uid: p.uid, kind: p.kind, from, len, missing: known === null, level })
    from += len
  }
  return out
}

export function BenchSchematic({ train, analysis }: { train: OpticalTrain; analysis: TrainAnalysis }) {
  const { requiredMm, assembledMm, knownLengthMm, nominalMm } = analysis
  const reach = Math.max(requiredMm ?? 0, knownLengthMm, nominalMm ?? 0, 20)
  const lead = reach * 0.13
  const span = reach + lead * 2
  const toPct = (mm: number) => ((mm + lead) / span) * 100
  const pct = (mm: number) => `${toPct(mm).toFixed(3)}%`
  const wide = (mm: number) => `${((Math.max(mm, 0) / span) * 100).toFixed(3)}%`

  const bodies = layOut(train, toPct)
  const byUid = new Map(bodies.map((b) => [b.uid, b]))
  const step = reach > 160 ? 10 : 5
  const ticks = Array.from({ length: Math.floor(reach / step) + 1 }, (_, i) => i * step)
  const inBeam = train.glass.filter((g) => g.enabled && byUid.has(g.host))
  const ahead = train.glass.filter((g) => g.enabled && g.host === 'ahead')

  const dims = [
    { label: 'Assembled', value: assembledMm, y: 268, quiet: false },
    { label: 'Required', value: requiredMm, y: 294, quiet: false },
    { label: 'Nominal', value: nominalMm, y: 320, quiet: true },
  ]
  const partText = train.parts.map((p, i) => {
    const l = effectiveLength(p, train.basis)
    return `${letter(i + 1)}: ${p.name}, ${l === null ? 'length unknown' : `${fixed(l)} mm`}`
  })
  const summary = `Optical train to scale. ${partText.join('. ')}. ${analysis.deltaMm === null ? 'Difference unknown.' : `The sensor sits ${signed(analysis.deltaMm)} mm from the required plane.`}`

  return (
    <figure className="bf-bench" data-tour="bench">
      <svg role="img" aria-label={summary} width="100%" height="372">
        <defs>
          <pattern id="bf-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" className="bf-hatch-line" />
          </pattern>
        </defs>

        <line x1="0" x2="100%" y1={AXIS} y2={AXIS} className="bf-axis" />

        {/* Corrector: a stub, because its body length is not part of this measurement */}
        <svg x="0" width={wide(lead)} y={AXIS - 64} height="128" viewBox="0 0 100 128" preserveAspectRatio="none">
          <path d="M0 4 H100 V34 H0 M0 124 H100 V94 H0" className="bf-body" />
          <path d="M0 4 H100 V34 H0 Z M0 124 H100 V94 H0 Z" fill="url(#bf-hatch)" />
          <path d="M24 34 Q38 64 24 94 H46 Q42 64 46 34 Z M60 34 Q46 64 60 94 H74 Q88 64 74 34 Z" className="bf-lens" />
        </svg>
        <text x={pct(-lead / 2)} y="48" textAnchor="middle" className="bf-letter">A</text>
        {ahead.map((g, i) => <rect key={g.uid} x={`${0.6 + i * 1.4}%`} width="0.6%" y={AXIS - BORE} height={BORE * 2} className="bf-glass bf-glass-ahead" />)}

        {/* Converging beam, focused on the required plane */}
        {requiredMm !== null && (
          <g className="bf-beam">
            <line x1={pct(0)} y1={AXIS - 22} x2={pct(requiredMm)} y2={AXIS} />
            <line x1={pct(0)} y1={AXIS + 22} x2={pct(requiredMm)} y2={AXIS} />
          </g>
        )}

        {bodies.map((b, i) => {
          const [up, down] = OUTER[b.kind]
          const x = pct(b.from)
          // The camera body runs on past its sensor.
          const width = b.kind === 'camera' ? wide(b.len + lead * 0.55) : wide(b.len)
          const labelX = pct(b.from + b.len / 2)
          const labelY = 48 - b.level * 17
          const walls = [{ y: AXIS - up, h: up - BORE }, { y: AXIS + BORE, h: down - BORE }]
          return (
            <g key={b.uid}>
              {walls.map((w) => (
                <g key={w.y}>
                  <rect x={x} width={width} y={w.y} height={w.h} className="bf-body" />
                  <rect x={x} width={width} y={w.y} height={w.h} fill="url(#bf-hatch)" />
                </g>
              ))}
              {b.kind === 'oag' && <rect x={pct(b.from + b.len * 0.38)} width={wide(b.len * 0.24)} y={AXIS - BORE} height="9" className="bf-prism" />}
              <line x1={labelX} x2={labelX} y1={labelY + 6} y2={AXIS - up} className="bf-leader" />
              <text x={labelX} y={labelY} textAnchor="middle" className="bf-letter">{letter(i + 1)}{b.missing ? '?' : ''}</text>
            </g>
          )
        })}

        {/* Glass at its true thickness, centered in the part that holds it */}
        {inBeam.map((g) => {
          const host = byUid.get(g.host)!
          const same = inBeam.filter((x) => x.host === g.host)
          const place = (same.indexOf(g) + 1) / (same.length + 1)
          const t = g.thicknessMm ?? 0
          return <rect key={g.uid} x={pct(host.from + host.len * place - t / 2)} width={wide(t)} y={AXIS - BORE} height={BORE * 2} className="bf-glass" />
        })}

        {requiredMm !== null && <line x1={pct(requiredMm)} x2={pct(requiredMm)} y1={AXIS - 82} y2="300" className="bf-plane" />}
        <rect x={pct(knownLengthMm)} width="2.5" y={AXIS - 23} height="46" className="bf-sensor" />

        <line x1={pct(0)} x2={pct(0)} y1={AXIS + 70} y2="350" className="bf-ext" />
        {dims.map((d) => d.value !== null && (
          <g key={d.label} className="bf-dim" data-quiet={d.quiet || undefined}>
            <line x1={pct(0)} x2={pct(d.value)} y1={d.y} y2={d.y} />
            <line x1={pct(0)} x2={pct(0)} y1={d.y - 4} y2={d.y + 4} />
            <line x1={pct(d.value)} x2={pct(d.value)} y1={d.y - 6} y2={d.y + 6} />
            <text x={pct(d.value / 2)} y={d.y + 4} textAnchor="middle">{d.label} {fixed(d.value)}</text>
          </g>
        ))}

        {/* Ruler, zero at the corrector's datum */}
        <g className="bf-ruler">
          <line x1={pct(0)} x2={pct(reach)} y1="346" y2="346" />
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pct(t)} x2={pct(t)} y1="346" y2={t % (step * 2) ? 350 : 353} />
              {t % (step * 2) === 0 && <text x={pct(t)} y="367" textAnchor="middle" className={t % (step * 4) ? 'fine' : undefined}>{t}</text>}
            </g>
          ))}
        </g>
      </svg>
      <figcaption>
        Lengths to scale, in millimeters from the corrector’s datum. Heights and the corrector body are not to scale. The beam closes at the required plane; the bright bar is your sensor.
      </figcaption>
    </figure>
  )
}
