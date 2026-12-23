// Still figures for the articles, drawn from the formulas and measurements the text cites.
import * as f from '@/lib/articles/formulas'
import { LineChart, HUES } from './Chart'

const range = (a: number, b: number, k: number) => Array.from({ length: k + 1 }, (_, i) => a + ((b - a) * i) / k)

// CIE 1924 (day) and CIE 1951 (night) standard eyes, every 10 nm from 400.
const DAY = [0.000396, 0.00121, 0.004, 0.0116, 0.023, 0.038, 0.06, 0.09098, 0.13902, 0.20802, 0.323, 0.503, 0.71, 0.862, 0.954, 0.99495, 0.995, 0.952, 0.87, 0.757, 0.631, 0.503, 0.381, 0.265, 0.175, 0.107, 0.061, 0.032, 0.017, 0.00821, 0.004102]
const NIGHT = [0.00929, 0.03484, 0.0966, 0.1998, 0.3281, 0.455, 0.567, 0.676, 0.793, 0.904, 0.982, 0.997, 0.935, 0.811, 0.65, 0.481, 0.3288, 0.2076, 0.1212, 0.0655, 0.03315, 0.01593, 0.00737, 0.003335, 0.001497, 0.000677, 0.0003129, 0.000148, 0.0000715, 0.00003533, 0.0000178]
const curve = (v: number[]) => v.map((y, i): [number, number] => [400 + i * 10, y])

const Eyes = ({ marks }: { marks: { at: number; label: string }[] }) => (
  <LineChart title="Sensitivity of day and night vision by color" x={{ label: 'Wavelength, nm (blue on the left, red on the right)', min: 400, max: 700, ticks: [400, 450, 500, 550, 600, 650, 700], unit: ' nm' }} y={{ label: 'Sensitivity, each eye’s best = 1', min: 0.00001, max: 1, log: true, ticks: [0.00001, 0.0001, 0.001, 0.01, 0.1, 1] }}
    series={[{ name: 'Night vision (rods)', points: curve(NIGHT) }, { name: 'Day vision (cones)', points: curve(DAY) }]} marks={marks} />
)

function Bars({ data, unit, label }: { data: [string, number][]; unit: string; label: string }) {
  const max = Math.max(...data.map((d) => d[1]))
  return <dl className="bars" aria-label={label}>{data.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><span style={{ width: `${(v / max) * 78}%` }} />{v} {unit}</dd></div>)}</dl>
}

const T = ({ x, y, children, end, mid, night }: { x: number; y: number; children: React.ReactNode; end?: boolean; mid?: boolean; night?: boolean }) => <text x={x} y={y} textAnchor={end ? 'end' : mid ? 'middle' : 'start'} className={night ? '!fill-[#dbe6ff]' : 'axis'}>{children}</text>

/** A defocused star: a bright disc with the secondary's shadow, moved off center by coma or squeezed by astigmatism. */
function Donut({ x, y, dx = 0, dy = 0, squeeze = 0, turn = 0 }: { x: number; y: number; dx?: number; dy?: number; squeeze?: number; turn?: number }) {
  return <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${1 + squeeze} ${1 - squeeze})`}><circle r="17" fill="#dbe6ff" /><circle r="6.5" cx={dx} cy={dy} fill="#0c1324" /></g>
}
function Field({ x, title, donut }: { x: number; title: string; donut: (u: number, v: number) => Omit<Parameters<typeof Donut>[0], 'x' | 'y'> }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <rect x="0" y="0" width="210" height="190" rx="4" fill="#0c1324" />
      {[-1, 0, 1].flatMap((v) => [-1, 0, 1].map((u) => <Donut key={`${u}${v}`} x={105 + u * 66} y={95 + v * 58} {...donut(u, v)} />))}
      <T x={105} y={210} mid>{title}</T>
    </g>
  )
}
const astig = (u: number, v: number, cu = 0, cv = 0) => { const a = u - cu, b = v - cv, r = Math.hypot(a, b); return { squeeze: Math.min(0.3, r * 0.17), turn: (Math.atan2(b, a) * 180) / Math.PI } }

// A repeatable random sequence, so the simulated pixels look the same on every visit.
const noise = (seed: number) => { let s = seed; const u = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }; return { u, g: () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()) } }
function trace(kind: 'normal' | 'warm' | 'blink', seed: number) {
  const r = noise(seed)
  return Array.from({ length: 60 }, () => { const jump = r.u(); return (kind === 'warm' ? 60 : 0) + (kind === 'blink' ? (jump < 0.11 ? 60 : jump > 0.92 ? -60 : 0) : 0) + r.g() * 4 })
}
function Trace({ y, title, data }: { y: number; title: string; data: number[] }) {
  return <g><T x={0} y={y - 40}>{title}</T><path d={`M0 ${y}H680`} stroke="#d8deea" />{data.map((v, i) => <circle key={i} cx={6 + i * 11.3} cy={y - v * 0.42} r="3.4" fill={Math.abs(v) > 30 ? HUES[1] : HUES[0]} />)}</g>
}

const phases: [string, number, 0 | 1 | 2][] = [['93% lit', 30, 0], ['Half lit', 90, 1], ['25% lit', 120, 2]]

export const FIGURES = {
  'eye-red': () => <Eyes marks={[{ at: 650, label: '650 nm' }]} />,
  'eye-nebula': () => <Eyes marks={[{ at: 501, label: 'oxygen, 501' }, { at: 656, label: 'hydrogen, 656' }]} />,
  'moon-distance': () => (
    <LineChart title="Sky brightening against distance from the Moon" x={{ label: 'Distance from the Moon, degrees', min: 10, max: 120, ticks: [10, 30, 60, 90, 120], unit: '°' }} y={{ label: 'Sky brighter by, magnitudes', min: 0, max: 4, ticks: [0, 1, 2, 3, 4] }}
      series={phases.map(([name, phaseAngle, hue]) => ({ name, hue, points: range(10, 120, 44).map((s): [number, number] => [s, f.moonlight({ phaseAngle, separation: s, moonZenith: 60, targetZenith: Math.abs(60 - s), darkSky: 21.6 })]) }))} />
  ),
  'airglow-cycle': () => <Bars label="Change in sky brightness from solar maximum to minimum, by color" unit="mag" data={[['Ultraviolet (U)', 0.6], ['Blue (B)', 0.3], ['Green (V)', 0.3], ['Red (R)', 0.4], ['Near infrared (I)', 0.2]]} />,
  twinkle: () => (
    <svg viewBox="0 0 680 250" role="img" aria-label="Two layers of moving air. The high layer casts light and dark patches on the ground. The low layer tilts the light and smears the image.">
      {[[0, 'High layer: brightness changes', 40, '#1f4fd8'], [350, 'Low layer: position and sharpness change', 160, '#c2620a']].map(([x, t, y, c]) => (
        <g key={t} transform={`translate(${x} 0)`}>
          <rect width="330" height="222" rx="4" fill="#f4f6fb" />
          <path d={`M10 ${y}q13-12 26 0t26 0 26 0 26 0 26 0 26 0 26 0 26 0 26 0 26 0 26 0 26 0`} fill="none" stroke={c as string} strokeWidth="3" />
          {x === 0 ? [40, 100, 160, 220, 280].map((a, i) => <path key={a} d={`M${a - 14} 8V40L${a + (i % 2 ? -26 : -5)} 200M${a + 14} 8V40L${a + (i % 2 ? 26 : 5)} 200`} stroke="#46516b" fill="none" />) : [60, 110, 160, 210, 260].map((a, i) => <path key={a} d={`M${a} 8V160L${a + [9, -8, 5, -10, 7][i]} 200`} stroke="#46516b" fill="none" />)}
          {x === 0 ? [40, 100, 160, 220, 280].map((a, i) => <rect key={a} x={a - (i % 2 ? 26 : 6)} y="201" width={i % 2 ? 52 : 12} height="9" fill={i % 2 ? '#b4bed2' : '#0c1324'} />) : <rect x="50" y="201" width="222" height="9" fill="#46516b" />}
          <text x="165" y="243" textAnchor="middle" className="axis">{t}</text>
        </g>
      ))}
    </svg>
  ),
  'mirror-air': () => (
    <svg viewBox="0 0 680 230" role="img" aria-label="Three mirrors: warm in still air, in a gentle draft, and in a brisk flow across the surface.">
      {[['Still air', 0], ['Gentle draft, 0.1 m/s', 1], ['Brisk flow, about 1 m/s', 2]].map(([t, k]) => {
        const x = Number(k) * 230
        return (
          <g key={t} transform={`translate(${x} 0)`}>
            <rect width="220" height="200" rx="4" fill="#f4f6fb" />
            <path d="M30 158q80 24 160 0v20H30z" fill="#a9c4f5" stroke="#1b2f66" />
            {k !== 2 && <path d={k === 0 ? 'M30 158q80 24 160 0v-22q-20 6-34-6t-28 4-26-8-30 8-42 2z' : 'M30 158q80 24 160 0v-18q-24-4-40-8t-40 6-44-2-36 4z'} fill="#c2620a" fillOpacity="0.28" />}
            {k === 2 && <path d="M30 158q80 24 160 0v-4q-80 22-160 0z" fill="#c2620a" fillOpacity="0.28" />}
            {k !== 2 && [70, 110, 150].map((a) => <path key={a} d={`M${a} 130q${k === 1 ? 14 : -9}-16 ${k === 1 ? 10 : 0}-32t${k === 1 ? 12 : 0}-32t${k === 1 ? 10 : 0}-30`} fill="none" stroke="#c2620a" strokeWidth="2" />)}
            {k !== 0 && [k === 1 ? 118 : 138, k === 1 ? 134 : 150].map((y) => <path key={y} d={`M${k === 1 ? 6 : 8} ${y}H${k === 1 ? 26 : 200}m-8-5l8 5-8 5`} fill="none" stroke="#1f4fd8" strokeWidth="2" />)}
            <text x="110" y="221" textAnchor="middle" className="axis">{t}</text>
          </g>
        )
      })}
    </svg>
  ),
  'collimation-field': () => (
    <svg viewBox="0 0 680 216" role="img" aria-label="Nine out-of-focus stars across the field for a miscollimated telescope, a half-corrected one and an aligned one.">
      <Field x={0} title="Out of line: center is lopsided" donut={() => ({ dx: 5, dy: -3 })} />
      <Field x={235} title="Center fixed, field uneven" donut={(u, v) => astig(u, v, -0.9, 0.5)} />
      <Field x={470} title="Aligned: even all round" donut={(u, v) => astig(u, v)} />
    </svg>
  ),
  spider: () => (
    <div className="spikes">
      {['No vanes', 'Four straight vanes', 'Three straight vanes', 'Three curved vanes'].map((t, i) => (
        <figure key={t}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the static build has no image optimizer */}
          <img src={`/figures/spider-${i + 1}.webp`} width={420} height={420} alt={`Computed star image: ${t.toLowerCase()}`} loading="lazy" decoding="async" />
          <figcaption>{t}</figcaption>
        </figure>
      ))}
    </div>
  ),
  roughness: () => (
    <svg viewBox="0 0 680 236" role="img" aria-label="Three kinds of mirror error, from one wide bend to fine grain, with the star image each one gives.">
      {[['Wide bend: figure', 0, 'M20 60q95-34 190 0'], ['Ripples: small-angle scatter', 1, 'M20 56q12-13 24 0t24 0 24 0 24 0 24 0 24 0 24 0 22 0'], ['Fine grain: wide, faint haze', 2, 'M20 56' + 'l3-6 3 6 3-5 4 6 3-6 3 5'.repeat(10)]].map(([t, k, d]) => (
        <g key={t} transform={`translate(${Number(k) * 230} 0)`}>
          <rect width="220" height="206" rx="4" fill="#0c1324" />
          <path d={d as string} fill="none" stroke="#a9c2ff" strokeWidth="2" />
          <g transform="translate(110 142)">
            {k === 0 && <><ellipse rx="20" ry="13" fill="#dbe6ff" fillOpacity="0.45" /><ellipse rx="11" ry="7" fill="#dbe6ff" /></>}
            {k === 1 && <><circle r="24" fill="#dbe6ff" fillOpacity="0.22" /><circle r="15" fill="#dbe6ff" fillOpacity="0.35" /><circle r="7" fill="#dbe6ff" /></>}
            {k === 2 && <><circle r="54" fill="#dbe6ff" fillOpacity="0.1" /><circle r="6" fill="#dbe6ff" /></>}
          </g>
          <text x="110" y="228" textAnchor="middle" className="axis">{t}</text>
        </g>
      ))}
    </svg>
  ),
  drizzle: () => (
    <svg viewBox="0 0 680 250" role="img" aria-label="Pixels from three shifted frames shrink to drops and fall on a finer grid.">
      {[['Frames shifted by part of a pixel', 0], ['Each pixel shrinks to a drop', 1], ['Drops land on a finer grid', 2]].map(([t, k]) => (
        <g key={t} transform={`translate(${Number(k) * 235} 0)`}>
          {k === 2 && range(0, 8, 8).map((i) => <path key={i} d={`M${10 + i * 25} 10V210M10 ${10 + i * 25}H210`} stroke="#b4bed2" />)}
          {[[0, 0, 0], [17, 13, 1], [32, 31, 2]].map(([a, b, h]) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => {
            const s = k === 0 ? 50 : 24, o = (50 - s) / 2
            return <rect key={`${h}${i}${j}`} x={12 + a + i * 50 + o} y={12 + b + j * 50 + o} width={s} height={s} fill={HUES[h]} fillOpacity={k === 0 ? 0.08 : 0.5} stroke={HUES[h]} strokeWidth={k === 0 ? 1.5 : 1} />
          })))}
          <text x="108" y="238" textAnchor="middle" className="axis">{t}</text>
        </g>
      ))}
    </svg>
  ),
  blink: () => (
    <svg viewBox="0 0 680 320" role="img" aria-label="Simulated signal of three pixels over 60 frames: a normal one, a warm one that stays high, and a blinking one that jumps between three levels.">
      <Trace y={70} title="Normal pixel" data={trace('normal', 11)} /><Trace y={190} title="Warm pixel: high in every frame, so a dark frame removes it" data={trace('warm', 23)} /><Trace y={290} title="Blinking pixel: jumps between three levels, so no dark frame matches it" data={trace('blink', 37)} />
    </svg>
  ),
} satisfies Record<string, () => React.ReactNode>
