// Pictures of the ideas in the articles: charts from the published formulas, and small panels that reflow on a phone.
import * as f from '@/lib/articles/formulas'
import { LineChart, type Axis, type Series } from './Chart'

const INK = '#0c1324', PALE = '#dbe6ff', BLUE = '#1f4fd8', ORANGE = '#c2620a', GOLD = '#f0a45c', GLASS = '#a9c4f5'
const range = (a: number, b: number, k: number) => Array.from({ length: k + 1 }, (_, i) => a + ((b - a) * i) / k)
const plot = (a: number, b: number, fn: (x: number) => number, k = 80) => range(a, b, k).map((x): [number, number] => [x, fn(x)])
const gauss = (x: number, width: number) => Math.exp(-4 * Math.LN2 * (x / width) ** 2)
const ax = (label: string, ticks: number[], unit = '', more: Partial<Axis> = {}): Axis => ({ label, min: ticks[0], max: ticks[ticks.length - 1], ticks, unit, ...more })
const chart = (title: string, x: Axis, y: Axis, series: Series[], marks?: { at: number; label: string }[]) => <LineChart title={title} x={x} y={y} series={series} marks={marks} />

export function Bars({ data, unit, label }: { data: [string, number][]; unit: string; label: string }) {
  const max = Math.max(...data.map((d) => d[1]))
  return <dl className="bars" aria-label={label}>{data.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><span style={{ width: `${(v / max) * 72}%` }} />{v}{/^[″%×]/.test(unit) ? '' : ' '}{unit}</dd></div>)}</dl>
}

/** Small drawings side by side, two to a row on a phone. Each one draws in a 220 by 170 box. */
function Panels({ items, night = true, h = 170, wide }: { items: [title: React.ReactNode, draw: React.ReactNode][]; night?: boolean; h?: number; wide?: boolean }) {
  return (
    <ul className={`panels${wide ? ' panels-wide' : ''}`}>
      {items.map(([title, draw], i) => <li key={i}><svg viewBox={`0 0 220 ${h}`} aria-hidden><rect width="220" height={h} rx="6" fill={night ? INK : '#f4f6fb'} />{draw}</svg><span>{title}</span></li>)}
    </ul>
  )
}
/** Steps joined by arrows. A marked step is the weak link or the point of the figure. */
const Flow = ({ steps }: { steps: [name: string, note: string, mark?: boolean][] }) => <ol className="flow">{steps.map(([a, b, m]) => <li key={a} data-mark={m || undefined}><b>{a}</b><span>{b}</span></li>)}</ol>
const Arrow = ({ d, c = GOLD, w = 2.5 }: { d: string; c?: string; w?: number }) => <><path d={d} fill="none" stroke={c} strokeWidth={w} markerEnd={`url(#tip-${c.slice(1)})`} /><defs><marker id={`tip-${c.slice(1)}`} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill={c} /></marker></defs></>

/** Visible light from 380 to 700 nm. */
const HUE_STOPS = [[380, '#3b1a6e'], [420, '#4527c4'], [460, '#1f5fe0'], [490, '#12b5c9'], [520, '#1fb34a'], [560, '#a6cf1f'], [585, '#f0c81e'], [610, '#f0861e'], [650, '#dc2a1e'], [700, '#7a120e']] as const
const nm = (v: number) => 14 + ((v - 380) / 320) * 372
const Rainbow = ({ id, y, h, dim }: { id: string; y: number; h: number; dim?: boolean }) => <><defs><linearGradient id={id}>{HUE_STOPS.map(([v, c]) => <stop key={v} offset={(v - 380) / 320} stopColor={c} />)}</linearGradient></defs><rect x="14" y={y} width="372" height={h} rx="3" fill={`url(#${id})`} opacity={dim ? 0.28 : 1} /></>
const Label = ({ x, y, children, mid, end, light, bold }: { x: number; y: number; children: React.ReactNode; mid?: boolean; end?: boolean; light?: boolean; bold?: boolean }) => <text x={x} y={y} textAnchor={mid ? 'middle' : end ? 'end' : 'start'} style={{ fill: light ? PALE : INK, fontWeight: bold ? 650 : 500 }}>{children}</text>

/** Star seen through big or small pixels. */
function Pixels({ width }: { width: number }) {
  const s = 100 / width / 1.0, k = Math.ceil(85 / s) // the star is always 100 units wide, the pixels change
  return <>{range(-k, k, 2 * k).flatMap((i) => range(-k, k, 2 * k).map((j) => { const v = gauss(Math.hypot((i + 0.18) * s, (j - 0.12) * s), 100 / 1.6); const x = 110 + (i - 0.5) * s, y = 85 + (j - 0.5) * s; return v < 0.03 || x < 0 || y < 0 || x + s > 220 || y + s > 170 ? null : <rect key={`${i}${j}`} x={x} y={y} width={s + 0.3} height={s + 0.3} fill={PALE} fillOpacity={v} /> }))}</>
}
/** A round view with a target and a sky background. */
const View = ({ sky, r, glow }: { sky: number; r: number; glow: number }) => <><circle cx="110" cy="85" r="76" fill={`rgb(${20 + sky * 150},${26 + sky * 130},${44 + sky * 95})`} />{[1, 0.75, 0.5, 0.25].map((k) => <circle key={k} cx="110" cy="85" r={r * k} fill={PALE} fillOpacity={glow} />)}</>
/** Dots in a block, the first one lit. */
const Odds = ({ of, cols }: { of: number; cols: number }) => { const rows = Math.ceil(of / cols), g = Math.min(200 / cols, 150 / rows); return <>{Array.from({ length: of }, (_, i) => <circle key={i} cx={110 + ((i % cols) - (cols - 1) / 2) * g} cy={85 + (Math.floor(i / cols) - (rows - 1) / 2) * g} r={g * (i ? 0.26 : 0.42)} fill={i ? '#46557c' : '#ffc46b'} />)}</> }
const Tube = ({ shift = 0, lean = 0, both }: { shift?: number; lean?: number; both?: boolean }) => (
  <><path d="M40 150q70-26 140 0v8H40z" fill={GLASS} /><path d="M110 10V160" stroke="#5b6c96" strokeDasharray="4 4" /><g transform={`translate(${110 + shift} 44) rotate(${lean})`}><rect x="-24" y="-5" width="48" height="10" rx="3" fill={GOLD} /><path d="M0 5V84" stroke={GOLD} strokeWidth="1.5" strokeDasharray="3 3" /></g>{both && null}</>
)
const Tripod = ({ turn, load }: { turn: number; load: [number, number] }) => {
  const foot = [0, 120, 240].map((a) => { const t = ((a + turn) * Math.PI) / 180; return [110 + 70 * Math.sin(t), 90 - 70 * Math.cos(t)] })
  return <><path d={`M${foot.map((p) => p.join(' ')).join('L')}z`} fill="#1a2f66" stroke="#7fa2ef" strokeDasharray="4 4" />{foot.map(([x, y]) => <g key={x}><path d={`M110 90L${x} ${y}`} stroke={GLASS} strokeWidth="5" /><circle cx={x} cy={y} r="7" fill={PALE} /></g>)}<path d={`M110 90L${load[0]} ${load[1]}`} stroke={GOLD} strokeWidth="3" /><circle cx={load[0]} cy={load[1]} r="9" fill={GOLD} /></>
}
const Mount = ({ flip }: { flip?: boolean }) => { const s = flip ? -1 : 1; return <><path d="M110 158V104" stroke={GLASS} strokeWidth="8" /><path d={`M${110 - 58 * s} 62L${110 + 58 * s} 98`} stroke={PALE} strokeWidth="6" transform="rotate(0)" /><rect x={110 - 58 * s - 14} y="26" width="28" height="66" rx="4" fill={BLUE} stroke="#a9c2ff" transform={`rotate(${-12 * s} ${110 - 58 * s} 60)`} /><circle cx={110 + 58 * s} cy="98" r="15" fill={GOLD} /><text x="14" y="162" style={{ fill: '#9db0dc', fontSize: 15 }}>West</text><text x="206" y="162" textAnchor="end" style={{ fill: '#9db0dc', fontSize: 15 }}>East</text></> }
const Vanes = ({ kind }: { kind: 0 | 4 | 3 | 'c' }) => <><circle cx="110" cy="85" r="70" fill="#dbe6ff" /><circle cx="110" cy="85" r="21" fill={INK} />{kind === 4 && <path d="M40 85H180M110 15V155" stroke={INK} strokeWidth="4" />}{kind === 3 && [0, 120, 240].map((a) => <path key={a} d="M110 85V15" stroke={INK} strokeWidth="4" transform={`rotate(${a} 110 85)`} />)}{kind === 'c' && [0, 120, 240].map((a) => <path key={a} d="M110 70A56 56 0 0 0 110 15" stroke={INK} strokeWidth="4" fill="none" transform={`rotate(${a} 110 85)`} />)}</>
const Pulse = ({ duty }: { duty: number }) => <><path d="M18 140H206" stroke="#46557c" /><path d={`M18 140${[0, 1, 2, 3].map((i) => `H${18 + i * 47}V50H${18 + i * 47 + 47 * duty}V140`).join('')}H206`} fill={GOLD} fillOpacity="0.25" stroke={GOLD} strokeWidth="3" /><text x="18" y="38" style={{ fill: PALE, fontSize: 15 }}>2 A</text></>
const Cone = ({ ratio, off }: { ratio: number; off: number }) => { const half = 130 / ratio / 2, L = 130, hit = (half * off) / L; return <><path d={`M20 ${85 - half}L${20 + L} 85L20 ${85 + half}z`} fill="#3f66c4" fillOpacity="0.5" /><path d={`M${20 + L} 85L${20 + L + off} ${85 - hit}V${85 + hit}z`} fill="#3f66c4" fillOpacity="0.5" /><path d={`M${20 + L} 30V140`} stroke="#7fa2ef" strokeDasharray="4 4" /><path d={`M${20 + L + off} 30V140`} stroke={PALE} strokeWidth="4" /><path d={`M${20 + L + off} ${85 - hit}V${85 + hit}`} stroke={GOLD} strokeWidth="7" /></> }
const Beam = ({ ratio }: { ratio: number }) => { const half = 150 / ratio / 2; return <>{[-1, -0.5, 0, 0.5, 1].map((k) => <path key={k} d={`M10 ${85 + k * half}L190 ${85 - (k * half) / 5}`} stroke={Math.abs(k) === 1 ? GOLD : '#7fa2ef'} strokeWidth="2.5" />)}<rect x="92" y="25" width="13" height="120" rx="2" fill={GLASS} fillOpacity="0.55" stroke={GLASS} /></> }
const Egg = ({ ra, dec }: { ra: number; dec: number }) => <>{[1, 0.72, 0.45].map((k) => <ellipse key={k} cx="110" cy="85" rx={f.guidedWidth(1.5, ra) * 20 * k} ry={f.guidedWidth(1.5, dec) * 20 * k} fill={PALE} fillOpacity={0.25 + (1 - k) * 0.7} />)}</>
/** A planet drawn to scale, 40 arcseconds wide, with its colors pulled apart by the air. */
const Fringe = ({ altitude }: { altitude: number }) => { const d = (f.dispersion(altitude, 450, 650) * 3) / 2; return <g style={{ mixBlendMode: 'screen' }}>{([[d, '#ff3a2a'], [0, '#22d64a'], [-d, '#2f5bff']] as const).map(([dy, c]) => <ellipse key={c} cx="110" cy={85 + dy} rx="60" ry="57" fill={c} style={{ mixBlendMode: 'screen' }} />)}{[-24, 6, 25].map((y) => <rect key={y} x="54" y={85 + y} width="112" height="7" fill="#000" fillOpacity="0.22" />)}</g> }
const Eye = ({ children }: { children?: React.ReactNode }) => <><circle cx="110" cy="85" r="74" fill="#cfc8b4" />{[[90, 60, 17], [135, 95, 22], [98, 115, 11], [140, 52, 8]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#a9a28e" />)}{children}</>
const Frames = ({ dither }: { dither?: boolean }) => <>{[0, 1, 2].map((i) => { const dx = dither ? [0, 13, -9][i] : 0, dy = dither ? [0, -8, 11][i] : 0; const x = 50 + i * 14 + dx, y = 30 + i * 10 + dy; return <g key={i}><rect x={x} y={y} width="110" height="88" fill="#14234a" fillOpacity="0.55" stroke="#7fa2ef" /><rect x={x + 72} y={y + 22} width="9" height="9" fill="#ff5a4a" /></g> })}<circle cx={dither ? 104 : 104} cy="84" r="5" fill={PALE} /></>
const TurnedStack = ({ angles }: { angles: number[] }) => <>{angles.map((a) => <rect key={a} x="40" y="35" width="140" height="100" fill="#7fa2ef" fillOpacity={0.13} stroke="#7fa2ef" transform={`rotate(${a} 110 85)`} />)}{[[110, 85, 6], [150, 60, 4], [70, 108, 4], [84, 56, 3], [138, 112, 3]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={PALE} />)}</>
const Trails = ({ kind }: { kind: 'drift' | 'turn' }) => <>{[[60, 50], [150, 40], [170, 120], [75, 130], [40, 95], [120, 145]].map(([x, y]) => kind === 'drift' ? <path key={x} d={`M${x} ${y}v24`} stroke={PALE} strokeWidth="5" strokeLinecap="round" /> : <path key={x} d={(() => { const r = Math.hypot(x - 110, y - 85), t = Math.atan2(y - 85, x - 110), u = t + 0.36; return `M${x} ${y}A${r} ${r} 0 0 1 ${110 + r * Math.cos(u)} ${85 + r * Math.sin(u)}` })()} stroke={PALE} strokeWidth="5" strokeLinecap="round" fill="none" />)}{kind === 'turn' ? <><circle cx="110" cy="85" r="6" fill={GOLD} /><circle cx="110" cy="85" r="13" fill="none" stroke={GOLD} strokeWidth="2" /></> : <path d="M110 70v24" stroke={GOLD} strokeWidth="6" strokeLinecap="round" />}</>

export const CONCEPTS = {
  'air-layers': () => (
    <svg viewBox="0 0 400 250" className="fit" role="img" aria-label="Heights in the air. Airliners fly near 10 km. The green airglow layer lies about 90 km up.">
      <defs><linearGradient id="al" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#060913" /><stop offset="0.6" stopColor="#0f2250" /><stop offset="1" stopColor="#3f66c4" /></linearGradient></defs>
      <rect width="400" height="250" rx="6" fill="url(#al)" /><rect y="42" width="400" height="17" fill="#5fd39a" fillOpacity="0.6" />
      {[30, 60, 90].map((k) => <g key={k}><path d={`M0 ${230 - k * 2}H10`} stroke={PALE} /><Label x={14} y={234 - k * 2} light>{k} km</Label></g>)}
      <path d="M0 230q200-14 400 0v20H0z" fill="#0c1734" /><path d="M250 210h30l-6-9h5l12 9h10q5 3 0 5h-51z" fill={PALE} />
      <Label x={90} y={55} light bold>Green glow of oxygen</Label><Label x={310} y={216} light>Airliner</Label><Label x={90} y={130} light>Mostly empty and dark</Label>
    </svg>
  ),
  'control-paths': () => <Panels wide items={[
    ['Closed controller: one box does it all', <><rect x="14" y="60" width="34" height="58" rx="5" fill="none" stroke={PALE} strokeWidth="3" /><rect x="86" y="62" width="52" height="52" rx="6" fill="#b3261e" />{[34, 85, 136].map((y) => <g key={y}><path d={`M138 88L178 ${y}`} stroke="#7fa2ef" strokeWidth="2.5" /><rect x="178" y={y - 12} width="30" height="24" rx="4" fill="#3f66c4" /></g>)}<path d="M52 88H82" stroke={PALE} strokeWidth="2.5" strokeDasharray="4 4" /></>],
    ['Mini PC: more parts, and each can be any brand', <><rect x="8" y="66" width="46" height="34" rx="3" fill="none" stroke={PALE} strokeWidth="3" /><path d="M4 106H58" stroke={PALE} strokeWidth="4" /><rect x="84" y="34" width="46" height="40" rx="4" fill="#26396b" stroke="#a9c2ff" /><rect x="84" y="98" width="46" height="40" rx="4" fill={ORANGE} />{[34, 85, 136].map((y) => <g key={y}><path d={`M130 54L178 ${y}`} stroke="#7fa2ef" strokeWidth="2.5" /><path d={`M130 118L178 ${y + 4}`} stroke={GOLD} strokeWidth="2" /><rect x="178" y={y - 12} width="30" height="24" rx="4" fill="#3f66c4" /></g>)}<path d="M58 82L82 58" stroke={PALE} strokeWidth="2.5" strokeDasharray="4 4" /></>],
  ]} />,
  'dispersion-curve': () => chart('Gap between blue and red against height above the horizon', ax('Height above the horizon, degrees', [15, 30, 45, 60, 75, 90], '°'), ax('Gap between blue and red, arcseconds', [0, 1, 2, 3], '″', { max: 3.5 }), [{ name: 'Blue to red gap', points: plot(15, 89.9, (a) => f.dispersion(a, 450, 650)) }, { name: 'Limit of an 8-inch telescope', points: plot(15, 89.9, () => f.dawes(203)), dash: true }]),
  fringes: () => <Panels items={[60, 30, 15].map((a) => [`${a}° up: ${f.dispersion(a, 450, 650).toFixed(1)}″ gap`, <Fringe key={a} altitude={a} />])} />,
  'eye-detail': () => <Bars label="Finest stripes one observer could see" unit="stripes per degree" data={[['Straight at it', 46], ['8° to the side', 10]]} />,
  patches: () => <Panels h={220} items={[[60, '60 mm: about one patch'], [200, '200 mm: about a dozen'], [400, '400 mm: about fifty']].map(([d, t]) => [t, <g key={d}>{range(0, 8, 8).flatMap((i) => range(0, 8, 8).map((j) => <rect key={`${i}${j}`} x={-3 + i * 25} y={-3 + j * 25} width="24" height="24" rx="6" fill={['#1a2f66', '#26468f', '#16264f', '#305ab4'][(i * 3 + j * 5 + i * j) % 4]} />))}<circle cx={d === 60 ? 109 : 110} cy={d === 60 ? 109 : 110} r={Number(d) / 4} fill="none" stroke="#ffc46b" strokeWidth="4" /></g>])} />,
  dither: () => <Panels wide items={[['No dithering: the bad pixel (red) lands on the same bit of sky every time', <Frames key="a" />], ['Dithering: it lands somewhere new each time, so stacking can throw it out', <Frames key="b" dither />]]} />,
  squeeze: () => chart('Brightness across a star before and after sharpening', ax('Distance from the center of the star, pixels', [-6, -4, -2, 0, 2, 4, 6]), ax('Brightness, blurred star’s peak = 1', [0, 1, 2, 3, 4]), [{ name: 'Blurred star, 4 pixels wide', points: plot(-6, 6, (x) => gauss(x, 4)) }, { name: 'Same light, 2 pixels wide', points: plot(-6, 6, (x) => 4 * gauss(x, 2)) }]),
  'solar-lines': () => (
    <svg viewBox="0 0 400 130" className="fit" role="img" aria-label="Visible light from violet to red. The calcium K line is at 393 nm, at the violet end. Hydrogen-alpha is at 656 nm, in the red.">
      <Rainbow id="sl" y={44} h={46} />{[393.4, 656.3].map((v) => <path key={v} d={`M${nm(v)} 34V98`} stroke={INK} strokeWidth="3" />)}
      <Label x={14} y={16} bold>Calcium K, 393 nm</Label><Label x={14} y={31}>edge of sight</Label><Label x={386} y={16} end bold>Hydrogen-alpha, 656 nm</Label><Label x={386} y={31} end>easy to see</Label>
      {[400, 500, 600, 700].map((v) => <Label key={v} x={nm(v)} y={114} mid={v < 700} end={v === 700}>{v}{v === 700 ? ' nm' : ''}</Label>)}
    </svg>
  ),
  'dark-temp': () => chart('Heat signal against sensor temperature', ax('Sensor temperature, °C', [-20, -10, 0, 10, 20], ' °C'), ax('Heat signal, electrons per second in each pixel', [0.0001, 0.001, 0.01, 0.1], '', { log: true }), [{ name: 'IMX585, from the maker’s figures', points: plot(-20, 20, (t) => f.darkCurrent(0.005, 0, t, 5.49)) }], [{ at: 0, label: '0 °C: 0.005' }]),
  'front-views': () => <Panels items={[[0.2, '20% wide: 4% of the light'], [0.33, '33% wide: 11%'], [0.47, '47% wide: 22%']].map(([e, t]) => [t, <g key={e}><circle cx="110" cy="85" r="74" fill={PALE} /><circle cx="110" cy="85" r={74 * Number(e)} fill={INK} /></g>])} />,
  'sky-fades': () => chart('Brightness of the sky in the eyepiece against magnification', ax('Magnification in a 102 mm telescope', [15, 45, 75, 105, 135], '×'), ax('Sky brightness, naked eye = 100', [0, 25, 50, 75, 100], '%'), [{ name: 'Sky in the eyepiece', points: plot(15, 135, (p) => f.surfaceBrightness(f.exitPupil(102, p)) * 100) }], [{ at: 51, label: '51×: 8%' }]),
  'lean-shift': () => <Panels items={[['Aligned', <Tube key="a" />], ['Leaning: the center star has a tail', <Tube key="b" lean={9} />], ['Leaning and shifted: the center looks clean, the edges do not', <Tube key="c" lean={9} shift={-20} />]]} />,
  'coma-zone': () => chart('Width of the sharp zone against focal ratio', ax('Focal ratio, f/', [3, 4, 5, 6, 7, 8]), ax('Width of the coma-free zone, mm', [0, 3, 6, 9, 12]), [{ name: 'Coma-free zone', points: plot(3, 8, (r) => 2 * f.comaFreeRadius(r)) }], [{ at: 5, label: 'f/5: 2.8 mm' }]),
  'edge-stars': () => <Panels items={[
    ['Coma: a comet, tail pointing outward on both sides of focus', <g key="a" transform="rotate(-28 110 85)">{range(0, 9, 9).map((i) => <circle key={i} cx={78 + i * 8} cy="85" r={5 + i * 2.6} fill={PALE} fillOpacity={0.42 - i * 0.034} />)}<circle cx="78" cy="85" r="7" fill="#fff" /></g>],
    ['Astigmatism: a line that turns when you refocus', <g key="b"><ellipse cx="72" cy="85" rx="9" ry="42" fill={PALE} fillOpacity="0.8" /><ellipse cx="150" cy="85" rx="42" ry="9" fill={PALE} fillOpacity="0.8" /></g>],
    ['Field curvature: a disc that sharpens when you refocus', <g key="c"><circle cx="72" cy="85" r="30" fill={PALE} fillOpacity="0.4" /><circle cx="154" cy="85" r="7" fill="#fff" /></g>],
  ]} />,
  'tripod-top': () => <Panels h={180} wide items={[['Load over a gap: closest to tipping', <Tripod key="a" turn={180} load={[110, 62]} />], ['Load over a leg: twice the distance to the edge', <Tripod key="b" turn={0} load={[110, 62]} />]]} />,
  'vane-shapes': () => <Panels items={[['No vanes: no spikes', <Vanes key="0" kind={0} />], ['Four straight: 4 spikes', <Vanes key="4" kind={4} />], ['Three straight: 6 spikes', <Vanes key="3" kind={3} />], ['Three curved: a soft glow', <Vanes key="c" kind="c" />]]} />,
  pulses: () => <Panels items={[[0.1, '10%'], [0.5, '50%'], [0.9, '90%']].map(([d, t]) => [`Dial at ${t}: full current, ${t} of the time`, <Pulse key={d} duty={Number(d)} />])} />,
  leak: () => <Bars label="Light from outside the window" unit="%" data={([['One 0.7 Å filter', 0.7, 1], ['One 0.5 Å filter', 0.5, 1], ['Two 0.7 Å filters', 0.7, 2], ['Two 0.5 Å filters', 0.5, 2]] as const).map(([t, w, c]): [string, number] => [t, Math.round(f.etalonLeak(w, c) * 100)])} />,
  'star-pixels': () => <Panels items={[[1.2, 'Star about 1 pixel wide: drizzle can help'], [2.5, '2.5 pixels wide: the borderline'], [6, '6 pixels wide: nothing to gain']].map(([w, t]) => [t, <Pixels key={w} width={Number(w)} />])} />,
  blackouts: () => <Panels items={[
    ['Right height: the whole view', <Eye key="a" />], ['Kidney bean: crossing heights differ', <Eye key="b"><path d="M58 50Q96 85 58 122Q34 86 58 50z" fill={INK} /></Eye>],
    ['Too far away: a dark ring', <Eye key="c"><circle cx="110" cy="85" r="60" fill="none" stroke={INK} strokeWidth="30" /></Eye>], ['Off to one side: one half goes black', <Eye key="d"><circle cx="66" cy="85" r="78" fill={INK} /></Eye>],
  ]} />,
  'glass-path': () => (
    <svg viewBox="0 0 400 170" className="fit" role="img" aria-label="Light coming to a point. With a filter in the way, the point moves back by a third of the glass thickness.">
      <rect width="400" height="170" rx="6" fill={INK} /><rect x="130" y="22" width="66" height="126" fill={GLASS} fillOpacity="0.45" stroke={GLASS} />
      {[1, -1].map((s) => <g key={s} fill="none"><path d={`M20 ${85 + s * 62}L290 85`} stroke="#7fa2ef" strokeWidth="2" strokeDasharray="5 5" /><path d={`M20 ${85 + s * 62}L130 ${85 + s * 36.7}L196 ${85 + s * 26.7}L312 85`} stroke="#ffc46b" strokeWidth="2.5" /></g>)}
      <path d="M290 40V130M312 40V130" stroke={PALE} /><Label x={163} y={16} mid light>Filter</Label><Label x={284} y={34} end light>Focus in air</Label><Label x={318} y={34} light>With glass</Label><Label x={301} y={148} mid light bold>⅓ of the thickness</Label>
    </svg>
  ),
  'filter-spots': () => <Panels wide items={[['Filter behind the flattener: add a third', <><rect x="30" y="35" width="18" height="100" rx="8" fill={GLASS} /><rect x="100" y="42" width="12" height="86" fill="#3f66c4" /><rect x="182" y="45" width="10" height="80" fill={GOLD} /><Arrow d="M52 150H178" c="#ffc46b" /></>], ['Filter in front: add nothing', <><rect x="30" y="42" width="12" height="86" fill="#3f66c4" /><rect x="72" y="35" width="18" height="100" rx="8" fill={GLASS} /><rect x="182" y="45" width="10" height="80" fill={GOLD} /><Arrow d="M94 150H178" c="#dbe6ff" /></>]]} />,
  eggs: () => <Panels items={[[0.5, 0.5, 'Both 0.5″: round'], [0.8, 0.5, '0.8″ and 0.5″: starting to stretch'], [1.0, 0.4, '1.0″ and 0.4″: an egg']].map(([a, b, t]) => [t, <Egg key={t} ra={Number(a)} dec={Number(b)} />])} />,
  'error-waves': () => chart('Position error of two mounts over time', ax('Time, seconds', [0, 120, 240, 360, 480], ' s'), ax('Error, arcseconds', [-20, -10, 0, 10, 20], '″'), [{ name: 'Harmonic: ±20″ in 288 s', points: plot(0, 480, (t) => 20 * Math.sin((2 * Math.PI * t) / 288), 120) }, { name: 'Good worm gear: ±5″ in 480 s', points: plot(0, 480, (t) => 5 * Math.sin((2 * Math.PI * t) / 480), 120) }]),
  'sun-share': () => <Bars label="Parts of sunlight that reach the eye" unit="parts per million" data={[['Visual film, density 5', 10], ['Herschel wedge', 46]]} />,
  'well-gain': () => chart('Electrons a pixel can hold against gain', ax('Gain setting', [0, 50, 100, 150, 200, 250, 300]), ax('Electrons before the pixel is full', [1000, 10000, 40000], '', { log: true }), [{ name: '40,000 at gain 0', points: plot(0, 300, (g) => f.fullWellAt(40000, g)) }], [{ at: 200, label: '200' }, { at: 252, label: '252' }]),
  jacket: () => (
    <svg viewBox="0 0 400 170" className="fit" role="img" aria-label="A Schmidt-Cassegrain telescope wrapped in foil, with a dew shield extending past the front and the back plate, handle and focus knob left clear.">
      <rect width="400" height="170" rx="6" fill={INK} /><rect x="110" y="50" width="180" height="82" fill="#26396b" /><rect x="110" y="42" width="180" height="98" rx="4" fill="none" stroke={GOLD} strokeWidth="7" /><path d="M60 42H110M60 140H110" stroke={GOLD} strokeWidth="7" strokeDasharray="10 4" /><rect x="104" y="50" width="7" height="82" fill={GLASS} /><path d="M290 50H312V132H290z" fill="#46557c" /><path d="M312 82H340V100H312z" fill={PALE} /><circle cx="320" cy="122" r="7" fill={PALE} />
      <Label x={200} y={30} mid light bold>Foil-faced bubble wrap</Label><Label x={54} y={98} end light>Shield</Label><Label x={386} y={124} end light>Knob free</Label><Label x={200} y={162} mid light>Extend it past the front glass, which faces the sky</Label>
    </svg>
  ),
  'lamp-lines': () => (
    <svg viewBox="0 0 400 200" className="fit" role="img" aria-label="Three strips. A broadband filter blocks yellow and orange. A sodium lamp shines mostly there. A white LED shines in blue, green, yellow and red, so most of it passes.">
      <Label x={14} y={16} bold>Old broadband filter: the gray part is blocked</Label><Rainbow id="l1" y={22} h={30} /><rect x={nm(540)} y="22" width={nm(630) - nm(540)} height="30" fill="#5b6680" />
      <Label x={14} y={82} bold>Sodium lamp: most of it falls in the gap</Label><Rainbow id="l2" y={88} h={30} dim />{[[568, 5, 0.7], [589, 14, 1], [616, 5, 0.6]].map(([v, w, o]) => <rect key={v} x={nm(v) - w / 2} y="88" width={w} height="30" fill="#ffb21e" fillOpacity={o} />)}
      <Label x={14} y={148} bold>White LED: spread out, so much of it passes</Label><Rainbow id="l3" y={154} h={30} dim /><svg x="0" y="154" width="400" height="30" viewBox="0 154 400 30"><path d={`M14 184${plot(380, 700, (v) => 184 - 28 * Math.min(1, Math.exp(-(((v - 452) / 13) ** 2)) + 0.75 * Math.exp(-(((v - 570) / 58) ** 2))), 90).map(([v, y]) => `L${nm(v).toFixed(1)} ${y.toFixed(1)}`).join('')}L386 184z`} fill="url(#l3)" /></svg>
    </svg>
  ),
  'air-cost': () => chart('Extra exposure against height of the target', ax('Height above the horizon, degrees', [20, 30, 45, 60, 75, 90], '°'), ax('Exposure needed, overhead = 1', [1, 1.5, 2, 2.5], '×'), [{ name: 'Same result as overhead', points: plot(20, 90, (a) => 10 ** (0.8 * 0.255 * (1 / Math.sin((a * Math.PI) / 180) - 1))) }], [{ at: 30, label: '30°: 1.6×' }]),
  odds: () => <Panels items={[['5 patches across: 1 frame in 9', <Odds key="a" of={9} cols={3} />], ['6 across: 1 in 50', <Odds key="b" of={50} cols={10} />], ['7 across: 1 in 370', <Odds key="c" of={370} cols={24} />]]} />,
  'three-powers': () => <Panels items={[['20×: bright sky, object too small', <View key="a" sky={0.75} r={7} glow={0.05} />], ['75×: darker sky, object big enough', <View key="b" sky={0.2} r={27} glow={0.13} />], ['200×: everything too dim', <View key="c" sky={0.02} r={62} glow={0.018} />]]} />,
  'mirror-blur': () => chart('Blur added by a warm mirror', ax('Mirror warmer than the air by, °C', [0, 1, 2, 3, 4, 5], ' °C'), ax('Blur from the mirror alone, arcseconds', [0, 1, 2, 3], '″'), [{ name: '3.6 m telescope in Hawaii', points: plot(0, 5, f.mirrorSeeing) }, { name: 'Small test mirror, about half', points: plot(0, 5, (t) => f.mirrorSeeing(t) / 2), dash: true }]),
  'scatter-curve': () => chart('Light scattered by surface grain', ax('Surface grain, nanometers rms', [0, 5, 10, 15, 20], ' nm'), ax('Light scattered away, percent', [0, 5, 10, 15, 20], '%'), [{ name: 'Scattered light', points: plot(0, 20, (r) => f.scatterShare(r) * 100) }], [{ at: 2, label: '2 nm: 0.2%' }]),
  'moon-month': () => chart('Extra exposure through the lunar month', ax('Days from full Moon', [-10, -5, 0, 5, 10]), ax('Exposure needed, no Moon = 1', [1, 3, 10], '×', { log: true, max: 16 }), ([['Dark site', 21.6], ['Suburb', 20], ['City', 18.5]] as const).map(([name, darkSky]) => ({ name, points: plot(-10, 10, (d) => f.exposureFactor(f.moonlight({ phaseAngle: Math.abs(d) * 12.2, separation: 60, moonZenith: 60, targetZenith: 0, darkSky })), 80) }))),
  'encoder-waves': () => chart('Position error with and without an encoder', ax('Time, seconds', [0, 100, 200, 300, 400], ' s', { max: 430 }), ax('Error, arcseconds', [-30, -15, 0, 15, 30], '″'), [{ name: 'No encoder: ±30″', points: plot(0, 430, (t) => 30 * Math.sin((2 * Math.PI * t) / 430)) }, { name: 'With encoder: ±2.5″', points: plot(0, 430, (t) => 2.5 * Math.sin((2 * Math.PI * t) / 430)) }]),
  cones: () => <Panels items={[2, 4, 7].map((r) => [`f/${r}: edge rays tilt ${f.coneAngle(r).toFixed(r === 2 ? 0 : 1)}°`, <Beam key={r} ratio={r} />])} />,
  'shift-curve': () => chart('Shift of a hydrogen filter against focal ratio', ax('Focal ratio, f/', [2, 3, 4, 5, 6, 7, 8]), ax('Shift toward blue, nanometers', [0, 1, 2, 3], ' nm'), [{ name: 'Average over the beam', points: plot(2, 8, (r) => -f.filterShift(r)) }, { name: 'Half of a 3 nm band', points: plot(2, 8, () => 1.5), dash: true }]),
  scores: () => <Bars label="Average score on 93 nebulae" unit="of 5" data={[['UHC', 3.55], ['O-III', 3.19], ['Broadband', 2.2], ['H-beta', 1.44]]} />,
  windows: () => (
    <svg viewBox="0 0 400 176" className="fit" role="img" aria-label="Parts of the spectrum passed by three filters. UHC passes a window about 25 nm wide around the oxygen and hydrogen-beta lines, O-III about 12 nm around oxygen, and H-beta a narrow slice at 486 nm.">
      {([['UHC: oxygen and hydrogen-beta', 482, 507], ['O-III: oxygen only', 494, 506], ['H-beta: one hydrogen line', 482, 490]] as const).map(([t, a, b], i) => <g key={t} transform={`translate(0 ${i * 58})`}><Label x={14} y={15} bold>{t}</Label><Rainbow id={`w${i}`} y={22} h={28} dim /><svg x={nm(a)} y="22" width={nm(b) - nm(a)} height="28" viewBox={`${nm(a)} 22 ${nm(b) - nm(a)} 28`}><rect x="14" y="22" width="372" height="28" fill={`url(#w${i})`} /></svg><rect x={nm(a)} y="20" width={nm(b) - nm(a)} height="32" fill="none" stroke={INK} strokeWidth="1.5" /></g>)}
    </svg>
  ),
  'newton-path': () => (
    <svg viewBox="0 0 400 190" className="fit" role="img" aria-label="Light enters a Newtonian telescope, bounces off the main mirror, then off the small tilted mirror and out through the focuser.">
      <rect width="400" height="190" rx="6" fill={INK} /><path d="M30 70H88M132 70H360V160H30" fill="none" stroke="#7f8cab" strokeWidth="4" /><path d="M88 70V44H132V70" fill="none" stroke="#7f8cab" strokeWidth="4" />
      <path d="M346 74q-16 41 0 82h10V74z" fill={GLASS} />{[84, 146].map((y) => <path key={y} d={`M30 ${y}H342L110 ${115 + (y - 115) * 0.36}L110 34`} fill="none" stroke="#ffc46b" strokeWidth="2" />)}<path d="M92 133L128 97l7 7-36 36z" fill="#3f66c4" stroke="#a9c2ff" />
      <Label x={110} y={24} mid light>Focuser</Label><Label x={146} y={122} light bold>1 and 2: small mirror</Label><Label x={334} y={182} end light bold>3: main mirror</Label>
    </svg>
  ),
  'sight-view': () => <Panels wide items={[
    ['A fast telescope, correctly aligned: the dark reflection sits off center', <g key="a"><circle cx="110" cy="85" r="74" fill="#26396b" /><circle cx="110" cy="85" r="60" fill={PALE} /><circle cx="102" cy="85" r="25" fill="#26396b" /><circle cx="110" cy="85" r="4" fill={GOLD} /></g>],
    ['Small mirror too far to one side: the main mirror is cut off', <g key="b"><circle cx="110" cy="85" r="74" fill="#26396b" /><clipPath id="sv"><circle cx="122" cy="85" r="54" /></clipPath><g clipPath="url(#sv)"><circle cx="96" cy="85" r="60" fill={PALE} /></g><circle cx="122" cy="85" r="54" fill="none" stroke="#7fa2ef" strokeWidth="2" /><circle cx="96" cy="85" r="4" fill={GOLD} /></g>],
  ]} />,
  'gap-wave': () => chart('Brightness of a stripe against the gap between the glasses', ax('Change of the gap, micrometers', [0, 0.2, 0.4, 0.6, 0.8, 1], ' µm'), ax('Brightness of the stripe, percent', [0, 25, 50, 75, 100], '%'), [{ name: 'Hydrogen light, 656 nm', points: plot(0, 1, (g) => 50 + 50 * Math.cos((4 * Math.PI * g) / 0.6563), 160) }], [{ at: 0.164, label: '0.16: dark' }]),
  'two-paths': () => <Panels wide items={[
    ['Guide scope: two telescopes that can bend apart', <><rect x="16" y="76" width="140" height="46" rx="4" fill="#26396b" stroke="#a9c2ff" /><rect x="50" y="34" width="80" height="20" rx="3" fill={ORANGE} transform="rotate(-6 90 44)" /><path d="M64 56V76M118 52V76" stroke={PALE} strokeWidth="4" /><rect x="160" y="84" width="32" height="30" rx="3" fill={BLUE} /><rect x="133" y="30" width="18" height="18" rx="2" fill={GOLD} /></>],
    ['Off-axis guider: a small prism shares one telescope', <><rect x="16" y="76" width="118" height="46" rx="4" fill="#26396b" stroke="#a9c2ff" /><path d="M16 84L176 97M16 114L176 101" stroke="#ffc46b" strokeWidth="1.5" /><path d="M134 80H160V118H134z" fill="none" stroke={PALE} strokeWidth="3" /><path d="M140 80l14 0-14 12z" fill={GLASS} /><path d="M146 80V54" stroke="#ffc46b" strokeWidth="2" /><rect x="135" y="30" width="22" height="22" rx="2" fill={GOLD} /><rect x="164" y="84" width="32" height="30" rx="3" fill={BLUE} /></>],
  ]} />,
  'drift-turn': () => <Panels wide items={[['Drift: every star slides the same way. A guider fixes this', <Trails key="a" kind="drift" />], ['Rotation: the field turns around the guide star. A guider cannot fix this', <Trails key="b" kind="turn" />]]} />,
  'smear-curve': () => chart('Smear at the corner against polar alignment error', ax('Polar alignment error, arcminutes', [0, 5, 10, 15, 20, 25, 30], '′'), ax('Smear after 5 minutes, micrometers', [0, 3, 6, 9], ' µm', { max: 10 }), [{ name: 'Star near the equator', points: plot(0, 30, (e) => f.polarSmear(e, 5, 15, 0)) }, { name: 'At 70° declination', points: plot(0, 30, (e) => f.polarSmear(e, 5, 15, 70)) }, { name: 'One 3.76 µm pixel', points: plot(0, 30, () => 3.76), dash: true }]),
  'weak-links': () => <Flow steps={[['Raindrop', 'lands on the sensor'], ['Wi-Fi', 'may have dropped', true], ['Computer', 'may be restarting', true], ['Program', 'may show an error', true], ['Mount', 'may not be parked', true], ['Roof', 'closes, if all went well']]} />,
  goggles: () => <Bars label="Light needed to see, compared with a fully covered eye" unit="×" data={[['Fully covered eye', 1], ['Red goggle, first test', 1.42], ['Red goggle, second test', 1.52]]} />,
  'focus-cones': () => <Panels wide items={[['f/4: a small error makes a wide blur', <Cone key="4" ratio={1.6} off={40} />], ['f/8: the same error, half the blur', <Cone key="8" ratio={3.2} off={40} />]]} />,
  'image-steps': () => <Flow steps={[['Calibrate', 'subtract the offset, divide by flats'], ['Align and stack', 'many frames become one'], ['Clean the background', 'remove uneven glow'], ['Fix the color', 'against known stars'], ['Stretch', 'bring faint parts into view'], ['Finish', 'noise, sharpness, crop']]} />,
  'frame-kinds': () => <Panels items={[
    ['Dark: warm pixels, glow and the offset', <g key="a">{Array.from({ length: 34 }, (_, i) => <rect key={i} x={12 + ((i * 67) % 196)} y={10 + ((i * 41) % 150)} width="4" height="4" fill={['#ff6a5a', '#6fe08a', '#7fa2ef'][i % 3]} />)}<circle cx="214" cy="10" r="52" fill="#7a3f9a" fillOpacity="0.45" /></g>],
    ['Flat: dim corners and dust', <g key="b"><defs><radialGradient id="fk"><stop offset="0" stopColor="#f3f5fa" /><stop offset="1" stopColor="#8b95ab" /></radialGradient></defs><rect width="220" height="170" rx="6" fill="url(#fk)" /><circle cx="70" cy="60" r="13" fill="none" stroke="#7f8cab" strokeWidth="5" /><circle cx="156" cy="118" r="9" fill="none" stroke="#7f8cab" strokeWidth="4" /></g>],
    ['Bias: only the fixed starting level', <rect key="c" width="220" height="170" rx="6" fill="#2b3550" />],
  ]} />,
  'turned-stack': () => <Panels items={[['One frame', <TurnedStack key="a" angles={[0]} />], ['After a turn of 15°', <TurnedStack key="b" angles={[0, 5, 10, 15]} />], ['After 40°: only the middle is covered by every frame', <TurnedStack key="c" angles={[0, 8, 16, 24, 32, 40]} />]]} />,
  'turn-speed': () => chart('Speed of field rotation against height', ax('Height above the southern horizon, degrees', [20, 30, 40, 50, 60, 70, 80], '°'), ax('Turn of the field, degrees per minute', [0, 0.3, 0.6, 0.9, 1.2], '°'), [{ name: 'Latitude 40°, looking south', points: plot(20, 80, (a) => f.fieldTurn(40, 180, a)) }]),
  'on-band': () => chart('Light passed by a filter that is on the line and one that is off', ax('Distance from the hydrogen line, ångströms', [-2, -1, 0, 1, 2], ' Å'), ax('Light passed, percent', [0, 25, 50, 75, 100], '%'), [{ name: 'On the line', points: plot(-2, 2, (x) => f.etalon(x, 0.7) * 100, 120) }, { name: 'Off by 0.5 Å', points: plot(-2, 2, (x) => f.etalon(x + 0.5, 0.7) * 100, 120) }], [{ at: 0, label: 'Hydrogen line' }]),
  cavity: () => (
    <svg viewBox="0 0 400 150" className="fit" role="img" aria-label="Light bounces between two half-mirrored plates. The color that fits the gap gets through, the others are sent back.">
      <rect width="400" height="150" rx="6" fill={INK} />{[150, 236].map((x) => <rect key={x} x={x} y="18" width="14" height="100" fill={GLASS} fillOpacity="0.6" stroke={GLASS} />)}
      <Arrow d="M20 44H146" c="#7fa2ef" /><Arrow d="M20 64H146" c="#ff6a5a" /><path d="M164 64L236 70L164 76L236 82L164 88L236 94" fill="none" stroke="#ff6a5a" strokeWidth="1.6" /><Arrow d="M254 70H380" c="#ff6a5a" /><Arrow d="M146 96H20" c="#7fa2ef" />
      <Label x={20} y={36} light>All colors in</Label><Label x={262} y={60} light bold>One color through</Label><Label x={20} y={114} light>The rest goes back</Label><Label x={200} y={138} mid light>The gap decides</Label>
    </svg>
  ),
  'heat-curve': () => chart('How tightly sunlight is squeezed along the telescope', ax('Distance from the lens, share of the way to focus', [0, 0.2, 0.4, 0.6, 0.8, 0.9]), ax('Light per area, at the lens = 1', [1, 10, 100], '×', { log: true }), [{ name: 'Concentration', points: plot(0, 0.9, (p) => 1 / (1 - p) ** 2) }], [{ at: 0.5, label: 'Halfway: 4×' }]),
  'read-total': () => <Bars label="Read noise in one hour of pictures" unit="electrons" data={[['6 frames of 10 min', 6], ['60 frames of 1 min', 60], ['360 frames of 10 s', 360]].map(([t, k]): [string, number] => [t as string, Number((2 * Math.sqrt(k as number)).toFixed(0))])} />,
  meridian: () => <Panels wide items={[['Before the flip: the weight hangs east, so extra weight pulls east', <Mount key="a" />], ['After the flip: the same extra weight now pulls west', <Mount key="b" flip />]]} />,
  'flicker-curve': () => chart('Flicker of a star against aperture', ax('Aperture, millimeters', [50, 100, 200, 300, 400], ' mm'), ax('Typical flicker in a 1-second exposure, percent', [0, 2, 4, 6, 8, 10], '%'), [{ name: 'Star at 30°', points: plot(50, 400, (d) => f.flicker(d / 1000, 1, 30) * 100) }, { name: 'Star overhead', points: plot(50, 400, (d) => f.flicker(d / 1000, 1, 90) * 100) }]),
  'volts-length': () => chart('Voltage at the far end against cable length', ax('Cable length, one way, meters', [0, 2, 4, 6, 8, 10], ' m'), ax('Volts that arrive, from 12.8 V at 5 A', [9, 10, 11, 12, 13], ' V'), [14, 18, 20].map((g) => ({ name: `${g} gauge`, points: plot(0, 10, (m) => 12.8 - f.voltsLost(g, m, 5)) }))),
  'rod-answer': () => <Bars label="How strongly night vision answers, its best color = 100" unit="%" data={[['Oxygen teal, 501 nm', 99], ['Hydrogen red, 656 nm', 0.04]]} />,
} satisfies Record<string, () => React.ReactNode>
