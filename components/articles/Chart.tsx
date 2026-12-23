'use client'
// One line chart for every article figure: labelled line ends, a crosshair readout and a table of the same numbers.
import { useState } from 'react'

export const HUES = ['#1f4fd8', '#c2620a', '#0a8f83'] as const
export interface Series { name: string; points: [number, number][]; dash?: boolean; hue?: 0 | 1 | 2 }
export interface Axis { label: string; min: number; max: number; ticks: number[]; log?: boolean; unit?: string }

const W = 680, H = 340, L = 58, R = 24, T = 34, B = 46
const tidy = (v: number) => (v === 0 ? '0' : v.toLocaleString('en-US', { maximumSignificantDigits: 3, useGrouping: false }))

export function LineChart({ series, x, y, marks = [], title }: { series: Series[]; x: Axis; y: Axis; marks?: { at: number; label: string }[]; title: string }) {
  const [at, setAt] = useState<number | null>(null)
  const px = (v: number) => L + ((v - x.min) / (x.max - x.min)) * (W - L - R)
  const yy = (v: number) => (y.log ? Math.log10(Math.max(v, y.min)) : v)
  const py = (v: number) => H - B - ((yy(Math.min(v, y.max)) - yy(y.min)) / (yy(y.max) - yy(y.min))) * (H - T - B)
  const xs = series[0].points.map((p) => p[0])
  const near = (s: Series, v: number) => s.points.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a))
  const hue = (s: Series, k: number) => HUES[s.hue ?? (k as 0)]
  const rows = xs.filter((_, i) => i % Math.max(1, Math.round(xs.length / 9)) === 0 || i === xs.length - 1)
  return (
    <div className="chart">
      <ul className="legend">{series.map((s, k) => <li key={s.name}><svg width="22" height="8" aria-hidden><path d="M0 4H22" stroke={hue(s, k)} strokeWidth="3" strokeDasharray={s.dash ? '5 4' : undefined} /></svg>{s.name}{at !== null && <b>{tidy(near(s, at)[1])}{y.unit ?? ''}</b>}</li>)}</ul>
      <div className="scroll-x" tabIndex={0} role="region" aria-label={title}>
        <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[520px]" role="img" aria-label={`${title}. The same numbers are in the table below.`}
          onPointerLeave={() => setAt(null)}
          onPointerMove={(e) => {
            const b = e.currentTarget.getBoundingClientRect()
            const v = x.min + ((((e.clientX - b.left) / b.width) * W - L) / (W - L - R)) * (x.max - x.min)
            setAt(v < x.min || v > x.max ? null : near(series[0], v)[0])
          }}>
          {y.ticks.map((t) => <g key={t}><path d={`M${L} ${py(t)}H${W - R}`} stroke="#e3e8f2" /><text x={L - 8} y={py(t) + 4} textAnchor="end">{tidy(t)}</text></g>)}
          {x.ticks.map((t) => <text key={t} x={px(t)} y={H - B + 18} textAnchor="middle">{tidy(t)}</text>)}
          <path d={`M${L} ${H - B}H${W - R}`} stroke="#b4bed2" />
          <text x={L - 46} y="14" className="axis">{y.label}</text>
          <text x={W - R} y={H - 6} textAnchor="end" className="axis">{x.label}</text>
          {marks.map((m, i) => <g key={m.label}><path d={`M${px(m.at)} ${T + 4}V${H - B}`} stroke="#5b6680" strokeDasharray="3 3" /><text x={px(m.at)} y={T - 2 - (i % 2) * 0} textAnchor={px(m.at) > W - 110 ? 'end' : 'middle'} className="axis">{m.label}</text></g>)}
          {series.map((s, k) => <path key={s.name} d={`M${s.points.map(([a, b]) => `${px(a).toFixed(1)} ${py(b).toFixed(1)}`).join('L')}`} fill="none" stroke={hue(s, k)} strokeWidth="2.25" strokeLinejoin="round" strokeDasharray={s.dash ? '6 5' : undefined} />)}
          {at !== null && <><path d={`M${px(at)} ${T}V${H - B}`} stroke="#0c1324" strokeWidth="1" />{series.map((s, k) => <circle key={s.name} cx={px(at)} cy={py(near(s, at)[1])} r="4.5" fill={hue(s, k)} stroke="#fff" strokeWidth="2" />)}<text x={Math.min(px(at) + 7, W - 90)} y={H - B - 8} className="axis">{tidy(at)}{x.unit ?? ''}</text></>}
        </svg>
      </div>
      <details className="facet !border-0"><summary className="small !min-h-9 !justify-start !font-[550] text-[var(--act)]">Show the numbers</summary>
        <div className="scroll-x"><table className="tbl tbl-tight"><thead><tr><th scope="col">{x.label}</th>{series.map((s) => <th scope="col" key={s.name}>{s.name}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r}><th scope="row">{tidy(r)}</th>{series.map((s) => <td key={s.name}>{tidy(near(s, r)[1])}</td>)}</tr>)}</tbody></table></div>
      </details>
    </div>
  )
}
