'use client'
// One line chart for every article figure: labelled line ends, a crosshair readout and a table of the same numbers.
import { useState } from 'react'

export const HUES = ['#1f4fd8', '#c2620a', '#0a8f83'] as const
export interface Series { name: string; points: [number, number][]; dash?: boolean; hue?: 0 | 1 | 2 }
export interface Axis { label: string; min: number; max: number; ticks: number[]; log?: boolean; unit?: string }

const tidy = (v: number) => (v === 0 ? '0' : v.toLocaleString('en-US', { maximumSignificantDigits: 3, useGrouping: false }))
interface Props { series: Series[]; x: Axis; y: Axis; marks?: { at: number; label: string }[]; title: string }
const near = (s: Series, v: number) => s.points.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a))
const hue = (s: Series, k: number) => HUES[s.hue ?? (k as 0)]

/** The drawing itself. A phone gets its own narrow version, so nothing has to be scrolled sideways or squinted at. */
function Plot({ series, x, y, marks = [], title, at, setAt, narrow }: Props & { at: number | null; setAt: (v: number | null) => void; narrow?: boolean }) {
  const [W, H, L, R, T, B] = narrow ? [360, 300, y.ticks.some((t) => tidy(t).length > 5) ? 56 : 46, 14, 40, 50] : [680, 340, 58, 24, 34, 46]
  const px = (v: number) => L + ((v - x.min) / (x.max - x.min)) * (W - L - R)
  const yy = (v: number) => (y.log ? Math.log10(Math.max(v, y.min)) : v)
  const py = (v: number) => H - B - ((yy(Math.min(v, y.max)) - yy(y.min)) / (yy(y.max) - yy(y.min))) * (H - T - B)
  const xTicks = narrow && x.ticks.length > 5 ? x.ticks.filter((_, i) => i % 2 === 0) : x.ticks
  // Long axis names take two lines on a phone.
  const wrap = (t: string) => { if (!narrow || t.length < 46) return [t]; const cut = t.lastIndexOf(' ', 44); return [t.slice(0, cut), t.slice(cut + 1)] }
  const yName = wrap(y.label), xName = wrap(x.label)
  return (
    <svg viewBox={`0 0 ${W} ${H + (xName.length - 1) * 15}`} className={narrow ? 'plot-narrow' : 'plot-wide'} role="img" aria-label={`${title}. The same numbers are in the table below.`}
      onPointerLeave={() => setAt(null)}
      onPointerMove={(e) => {
        const b = e.currentTarget.getBoundingClientRect()
        const v = x.min + ((((e.clientX - b.left) / b.width) * W - L) / (W - L - R)) * (x.max - x.min)
        setAt(v < x.min || v > x.max ? null : near(series[0], v)[0])
      }}>
      {y.ticks.map((t) => <g key={t}><path d={`M${L} ${py(t)}H${W - R}`} stroke="#e3e8f2" /><text x={L - 8} y={py(t) + 4} textAnchor="end">{tidy(t)}</text></g>)}
      {xTicks.map((t) => <text key={t} x={px(t)} y={H - B + 18} textAnchor={narrow && t === x.max ? 'end' : 'middle'} dx={narrow && t === x.max ? 6 : 0}>{tidy(t)}</text>)}
      <path d={`M${L} ${H - B}H${W - R}`} stroke="#b4bed2" />
      {yName.map((t, i) => <text key={t} x={narrow ? 0 : L - 46} y={(yName.length > 1 ? 11 : 14) + i * 15} className="axis">{t}</text>)}
      {xName.map((t, i) => <text key={t} x={W - R} y={H - 6 + i * 15} textAnchor="end" className="axis">{t}</text>)}
      {marks.map((m) => <g key={m.label}><path d={`M${px(m.at)} ${T + 4}V${H - B}`} stroke="#5b6680" strokeDasharray="3 3" /><text x={px(m.at)} y={T - 2} textAnchor={px(m.at) > W - 110 ? 'end' : px(m.at) < L + 50 ? 'start' : 'middle'} className="axis">{m.label}</text></g>)}
      {series.map((s, k) => <path key={s.name} d={`M${s.points.map(([a, b]) => `${px(a).toFixed(1)} ${py(b).toFixed(1)}`).join('L')}`} fill="none" stroke={hue(s, k)} strokeWidth="2.25" strokeLinejoin="round" strokeDasharray={s.dash ? '6 5' : undefined} />)}
      {at !== null && <><path d={`M${px(at)} ${T}V${H - B}`} stroke="#0c1324" strokeWidth="1" />{series.map((s, k) => <circle key={s.name} cx={px(at)} cy={py(near(s, at)[1])} r="4.5" fill={hue(s, k)} stroke="#fff" strokeWidth="2" />)}<text x={Math.min(px(at) + 7, W - 90)} y={H - B - 8} className="axis">{tidy(at)}{x.unit ?? ''}</text></>}
    </svg>
  )
}

export function LineChart(p: Props) {
  const { series, x, y } = p
  const [at, setAt] = useState<number | null>(null)
  const xs = series[0].points.map((q) => q[0])
  const rows = xs.filter((_, i) => i % Math.max(1, Math.round(xs.length / 9)) === 0 || i === xs.length - 1)
  return (
    <div className="chart">
      <ul className="legend">{series.map((s, k) => <li key={s.name}><svg width="22" height="8" aria-hidden><path d="M0 4H22" stroke={hue(s, k)} strokeWidth="3" strokeDasharray={s.dash ? '5 4' : undefined} /></svg>{s.name}{at !== null && <b>{tidy(near(s, at)[1])}{y.unit ?? ''}</b>}</li>)}</ul>
      <Plot {...p} at={at} setAt={setAt} /><Plot {...p} at={at} setAt={setAt} narrow />
      <details className="facet !border-0"><summary className="small !min-h-9 !justify-start !font-[550] text-[var(--act)]">Show the numbers</summary>
        <div className="scroll-x"><table className="tbl tbl-tight"><thead><tr><th scope="col">{x.label}</th>{series.map((s) => <th scope="col" key={s.name}>{s.name}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r}><th scope="row">{tidy(r)}</th>{series.map((s) => <td key={s.name}>{tidy(near(s, r)[1])}</td>)}</tr>)}</tbody></table></div>
      </details>
    </div>
  )
}
