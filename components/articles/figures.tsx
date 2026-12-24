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
  return <dl className="bars" aria-label={label}>{data.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><span style={{ width: `${(v / max) * 78}%` }} />{v}{/^[″%]/.test(unit) ? '' : ' '}{unit}</dd></div>)}</dl>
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
  'lamp-blue': () => <Bars label="Share of radiant power between 405 and 530 nanometers" unit="%" data={[['High-pressure sodium', 9], ['White LED, 4000 K', 29.5]]} />,
  'pi-memory': () => <Bars label="Memory named on the PixInsight requirements page" unit="GB" data={[['Listed, unsupported', 16], ['Supported minimum', 32], ['Practical minimum', 64], ['Recommended', 128]]} />,
  slopes: () => <Bars label="Peak drift for four kinds of mount error" unit="″ per second" data={[['Good worm gear: ±5″ in 480 s', 5, 480], ['Harmonic: ±20″ in 430 s', 20, 430], ['Harmonic: ±20″ in 288 s', 20, 288], ['Ripple: ±0.5″ in 2.9 s', 0.5, 2.9]].map(([k, a, p]): [string, number] => [k as string, Number(f.errorSlope(a as number, p as number).toFixed(2))])} />,
  encoder: () => <Bars label="Peak drift with and without an encoder" unit="″ per second" data={[['No encoder: ±30″', Number(f.errorSlope(30, 430).toFixed(2))], ['With encoder: ±2.5″', Number(f.errorSlope(2.5, 430).toFixed(2))]]} />,
  swamp: () => (
    <LineChart title="Share of a perfect camera’s result against sky signal" x={{ label: 'Sky signal in one frame, times read noise squared', min: 0, max: 50, ticks: [0, 3, 10, 20, 30, 40, 50], unit: '×' }} y={{ label: 'Share of a perfect camera’s result', min: 0, max: 100, ticks: [0, 25, 50, 75, 100], unit: '%' }}
      series={[{ name: 'Signal against noise', points: range(0, 50, 100).map((k): [number, number] => [k, f.swampShare(k) * 100]) }]} marks={[{ at: 10, label: '10×: 95%' }]} />
  ),
  double: () => (
    <LineChart title="Light passed by one and by two hydrogen-alpha filters" x={{ label: 'Distance from the center of the line, ångströms', min: -3, max: 3, ticks: [-3, -2, -1, 0, 1, 2, 3], unit: ' Å' }} y={{ label: 'Light passed, peak = 1', min: 0.0001, max: 1, log: true, ticks: [0.0001, 0.001, 0.01, 0.1, 1] }}
      series={[1, 2].map((c) => ({ name: c === 1 ? 'One filter' : 'Two filters', points: range(-3, 3, 120).map((x): [number, number] => [x, f.etalon(x, 0.7) ** c]) }))} />
  ),
  'corner-patterns': () => (
    <svg viewBox="0 0 680 216" role="img" aria-label="Star blur across the frame. Wrong spacing: all corners equally soft. Tilt: one side soft. Flexure: the soft side changes with the direction of the telescope.">
      {([['Wrong spacing: all corners alike', (u, v) => Math.hypot(u, v)], ['Tilt: one side is worse', (u, v) => Math.max(0, u + 0.4 * v + 0.35)], ['Flexure: the bad side moves', (u, v) => Math.max(0, v + 0.3)]] as [string, (u: number, v: number) => number][]).map(([t, blur], k) => (
        <g key={t} transform={`translate(${k * 235} 0)`}>
          <rect width="210" height="190" rx="4" fill="#0c1324" />
          {[-1, -0.5, 0, 0.5, 1].flatMap((v) => [-1, -0.5, 0, 0.5, 1].map((u) => { const b = blur(u, v); return <circle key={`${u}${v}`} cx={105 + u * 82} cy={95 + v * 72} r={2.5 + b * 6} fill="#dbe6ff" fillOpacity={1 - Math.min(0.6, b * 0.4)} /> }))}
          {k === 2 && <path d="M105 60a34 34 0 1 1-30 18m-6 8l6-9 9 6" fill="none" stroke="#f0a45c" strokeWidth="2.5" />}
          <T x={105} y={210} mid>{t}</T>
        </g>
      ))}
    </svg>
  ),
  'bxt-order': () => (
    <svg viewBox="0 0 680 150" role="img" aria-label="Order of steps: stack and combine, correct only, calibrate color, sharpen, reduce noise, stretch. The first four happen on linear data.">
      <path d="M0 12H574" stroke="#1f4fd8" strokeWidth="2" /><path d="M582 12H680" stroke="#c2620a" strokeWidth="2" />
      <T x={287} y={32} mid>Linear data</T><T x={631} y={32} mid>Stretched</T>
      {[['Stack and', 'combine'], ['Correct', 'Only'], ['Calibrate', 'color'], ['Sharpen', ''], ['Reduce', 'noise'], ['Stretch', '']].map(([a, b], i) => (
        <g key={a} transform={`translate(${i * 116.4} 48)`}>
          <rect width="98" height="70" rx="6" fill={i === 1 || i === 3 ? '#1f4fd8' : '#f4f6fb'} stroke={i === 1 || i === 3 ? '#1f4fd8' : '#b4bed2'} />
          {[a, b].map((t, j) => <text key={j} x="49" y={(b ? 32 : 40) + j * 18} textAnchor="middle" className={i === 1 || i === 3 ? '!fill-white' : 'axis'}>{t}</text>)}
          {i < 5 && <path d="M102 35h11m-5-5l5 5-5 5" fill="none" stroke="#46516b" strokeWidth="2" />}
        </g>
      ))}
      <rect x="0" y="133" width="12" height="12" rx="2" fill="#1f4fd8" /><T x={18} y={144}>BlurXTerminator steps</T>
    </svg>
  ),
  kidney: () => (
    <svg viewBox="0 0 680 260" role="img" aria-label="Light leaves an eyepiece. Rays from the center cross high above the lens, rays from the edge cross lower, so one eye position cannot catch both.">
      <rect x="20" y="70" width="120" height="120" rx="6" fill="#e3e8f2" stroke="#46516b" /><path d="M140 72q26 58 0 116z" fill="#a9c4f5" stroke="#1b2f66" />
      <T x={80} y={214} mid>Eyepiece</T>
      {[-22, 0, 22].map((o) => <path key={o} d={`M150 ${130 + o}L470 ${130 + o}`} stroke="#1f4fd8" strokeWidth="2" />)}
      {[[-1, 1], [1, 1]].map(([s]) => [-14, 0, 14].map((o) => <path key={`${s}${o}`} d={`M148 ${130 + s * 46 + o * 0.9}L420 ${130 - s * 53.7 + o * 0.9}`} stroke="#c2620a" strokeWidth="2" />))}
      <path d="M273 40V220" stroke="#c2620a" strokeDasharray="4 4" /><T x={273} y={32} mid>Edge light crosses here</T>
      <path d="M420 58V88M420 172V202" stroke="#0c1324" strokeWidth="7" strokeLinecap="round" /><path d="M420 88V108M420 152V172" stroke="#46516b" strokeWidth="7" />
      <T x={420} y={226} mid>Pupil held here</T><T x={420} y={244} mid>catches only the center</T>
      <T x={490} y={135}>Center of the view</T><T x={436} y={74}>Edge of the view: blocked</T><T x={436} y={194}>Edge of the view: blocked</T>
    </svg>
  ),
  'collimation-tools': () => (
    <svg viewBox="0 0 680 246" role="img" aria-label="Table of tools. Sight tube: centers the small mirror well, tilts it partly. Laser: tilts the small mirror well, main mirror partly. Cheshire or Barlowed laser: main mirror well. Star: shows the final result only.">
      {[['Small mirror', 'centered'], ['Small mirror', 'tilted'], ['Main mirror', 'tilted'], ['Final', 'result']].map(([a, b], i) => <g key={i}><T x={255 + i * 125} y={14} mid>{a}</T><T x={255 + i * 125} y={31} mid>{b}</T></g>)}
      {([['Sight tube', [2, 1, 0, 0]], ['Laser', [0, 2, 1, 0]], ['Cheshire or Barlowed laser', [0, 0, 2, 0]], ['Star at high power', [0, 0, 1, 2]]] as [string, number[]][]).map(([t, v], j) => (
        <g key={t}><path d={`M0 ${44 + j * 50}H680`} stroke="#d8deea" /><T x={0} y={74 + j * 50}>{t}</T>
          {v.map((k, i) => <g key={i} transform={`translate(${255 + i * 125} ${69 + j * 50})`}><circle r="11" fill={k === 2 ? '#1f4fd8' : '#fff'} stroke={k ? '#1f4fd8' : '#b4bed2'} strokeWidth="2" />{k === 1 && <path d="M0-11A11 11 0 0 0 0 11z" fill="#1f4fd8" />}</g>)}
        </g>
      ))}
    </svg>
  ),
  'sky-cooling': () => (
    <svg viewBox="0 0 680 240" role="img" aria-label="Two telescope tubes under a clear sky. The bare one radiates heat upward and cold air sinks inside. The wrapped one keeps still air.">
      {['Bare tube', 'Wrapped in shiny foil'].map((t, k) => (
        <g key={t} transform={`translate(${k * 350} 0)`}>
          <rect width="330" height="210" rx="4" fill="#0c1324" />{[40, 95, 150, 215, 290].map((x, i) => <circle key={x} cx={x} cy={18 + (i % 3) * 9} r="1.6" fill="#dbe6ff" />)}
          <rect x="45" y="100" width="240" height="80" rx="4" fill="#dbe6ff" stroke={k ? '#f0a45c' : '#7f8cab'} strokeWidth={k ? 7 : 2} />
          {[85, 135, 185, 235].map((x) => <path key={x} d={`M${x} 88V${k ? 74 : 48}m-5 7l5-7 5 7`} fill="none" stroke="#f0a45c" strokeWidth={k ? 1.5 : 3} />)}
          {k === 0 ? [90, 150, 210].map((x) => <path key={x} d={`M${x} 108v44q0 14 14 14t14-14v-26m-6 8l6-8 6 8`} fill="none" stroke="#1f4fd8" strokeWidth="2.5" />) : [122, 140, 158].map((y) => <path key={y} d={`M70 ${y}H260`} stroke="#8ea4d8" strokeWidth="2" />)}
          <T x={165} y={232} mid>{t}</T>
        </g>
      ))}
    </svg>
  ),
  balance: () => (
    <svg viewBox="0 0 680 230" role="img" aria-label="Gear teeth. In balance the worm tooth floats in the gap. With extra weight to the east it rests against one side.">
      {['Even balance, gear with free play', 'Slightly heavy to the east'].map((t, k) => (
        <g key={t} transform={`translate(${k * 350} 0)`}>
          <rect width="330" height="200" rx="4" fill="#f4f6fb" />
          <path d="M20 190V120H60L75 60H115L130 120H200L215 60H255L270 120H310V190z" fill="#a9c4f5" stroke="#1b2f66" />
          <path d={`M${k ? 131 : 140} 20H${k ? 189 : 198}L${k ? 177 : 186} 100H${k ? 143 : 152}z`} transform={k ? 'translate(-9 0)' : 'translate(-4 0)'} fill="#46516b" />
          {k === 0 ? <path d="M150 40h30m-6-5l6 5-6 5M180 40h-30m6-5l-6 5 6 5" fill="none" stroke="#fff" strokeWidth="2" /> : <path d="M66 164H140m-8-6l8 6-8 6" fill="none" stroke="#c2620a" strokeWidth="4" />}
          {k === 1 && <T x={150} y={169}>steady push</T>}
          <T x={165} y={222} mid>{t}</T>
        </g>
      ))}
    </svg>
  ),
  safety: () => (
    <svg viewBox="0 0 680 236" role="img" aria-label="Three layers. Forecast: useful before you start, needs internet and computer. Local sensors: stop and park, need the computer. Rain sensor wired to the roof: closes the roof with no computer.">
      {[['1. Forecast', 'Decides whether to start', 'Needs internet and computer'], ['2. Cloud, humidity and rain sensors', 'Stop, park and close', 'Need the computer'], ['3. Rain relay wired to the roof', 'Closes the roof', 'Needs only power']].map(([a, b, c], i) => (
        <g key={a} transform={`translate(0 ${i * 80})`}>
          <rect width="680" height="68" rx="6" fill={i === 2 ? '#1f4fd8' : '#f4f6fb'} stroke={i === 2 ? '#1f4fd8' : '#b4bed2'} />
          {[[a, 20], [b, 280], [c, 480]].map(([t, x]) => <text key={t} x={x} y="39" className={i === 2 ? '!fill-white' : 'axis'}>{t}</text>)}
        </g>
      ))}
    </svg>
  ),
  heat: () => (
    <svg viewBox="0 0 680 230" role="img" aria-label="A refractor in cross-section. A heat filter in front is wide and cool. Halfway down the beam is narrower and hotter. Near focus the spot is tiny and very hot.">
      <path d="M150 35H610V195H150z" fill="#f4f6fb" stroke="#46516b" /><path d="M150 45L600 111V119L150 185z" fill="#ffd9a8" /><path d="M20 45H150V185H20z" fill="#ffe9cc" />
      <path d="M150 40q16 75 0 150q-16-75 0-150z" fill="#a9c4f5" stroke="#1b2f66" />
      <path d="M100 42V188" stroke="#0a8f83" strokeWidth="6" /><path d="M375 76V154" stroke="#c2620a" strokeWidth="6" /><path d="M560 103V127" stroke="#b3261e" strokeWidth="6" />
      <T x={100} y={20} mid>In front: best</T><T x={375} y={20} mid>Inside: reflecting type only</T><T x={576} y={20} mid>Near focus: never</T>
      <T x={100} y={218} mid>1×</T><T x={375} y={218} mid>4× as tight</T><T x={560} y={218} mid>over 100×</T>
    </svg>
  ),
  wedge: () => (
    <svg viewBox="0 0 680 250" role="img" aria-label="Sunlight enters a prism. 95.4 percent goes through to a heat trap. 4.6 percent is reflected up through a gray filter that passes a thousandth to the eye.">
      <path d="M10 170H300" stroke="#e08a1e" strokeWidth="26" /><path d="M300 170H500" stroke="#e08a1e" strokeWidth="24" /><path d="M300 170V112" stroke="#e08a1e" strokeWidth="5" /><path d="M300 96V52" stroke="#e08a1e" strokeWidth="1.5" />
      <path d="M262 208L338 132L350 214z" fill="#a9c4f5" fillOpacity="0.85" stroke="#1b2f66" />
      <rect x="500" y="130" width="60" height="80" rx="4" fill="#46516b" /><rect x="270" y="96" width="60" height="16" rx="2" fill="#0c1324" />
      <T x={14} y={146}>Sunlight, 100%</T><T x={376} y={146}>95.4% passes</T><T x={570} y={174}>Heat trap</T><T x={342} y={109}>Fixed gray filter, density 3</T><T x={312} y={126}>4.6%</T><T x={312} y={62}>About 0.005% to the eye</T><T x={288} y={240}>Prism</T>
    </svg>
  ),
  newton: () => (
    <svg viewBox="0 0 680 270" role="img" aria-label="Parallel sensor and window give wide stripes. A tilted pair gives stripes too fine to see.">
      {['Parallel: wide stripes', 'Tilted: too fine to see'].map((t, k) => (
        <g key={t} transform={`translate(${k * 350} 0)`}>
          <rect width="330" height="110" rx="4" fill="#f4f6fb" />
          <path d={k ? 'M40 42L290 18V26L40 50z' : 'M40 30H290V38H40z'} fill="#a9c4f5" stroke="#1b2f66" /><path d="M40 88H290V98H40z" fill="#46516b" />
          <path d="M120 6V88M124 88V42M128 42V88" stroke="#c2620a" strokeWidth="2" fill="none" /><T x={298} y={k ? 26 : 38}>{''}</T>
          <text x="180" y="66" className="axis">echo between them</text>
          {range(0, 249, 249).map((i) => <rect key={i} x={40 + i} y="126" width="1.3" height="110" fill="#c22a2a" fillOpacity={k ? 0.62 + 0.03 * Math.cos(i * 1.6) : 0.62 + 0.3 * Math.cos((i / 249) * 2 * Math.PI * 5)} />)}
          <T x={165} y={262} mid>{t}</T>
        </g>
      ))}
    </svg>
  ),
} satisfies Record<string, () => React.ReactNode>
