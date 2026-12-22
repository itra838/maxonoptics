// Technical drawings made from a product's own published dimensions. Each shape is drawn in millimetres and scaled
// to fit, so proportions are right even though styling is schematic. A real photo replaces it when there is one.
import type { ReactNode } from 'react'
import { Photo } from './Photo'
import { diagonal, isCooled, n, type StoreItem } from '@/lib/store/item'

type Pt = [number, number]
interface Dim { a: Pt; b: Pt; label: string; off: number }
interface Shape { box: [number, number, number, number]; art: ReactNode; dims?: Dim[]; schematic?: boolean }

const W = 400

/** Centred rectangle on the optical axis: from x, for w, with the given height. */
const Bar = ({ x, w, h, y = 0, r = 2, fill = 'var(--draw-fill)' }: { x: number; w: number; h: number; y?: number; r?: number; fill?: string }) => (
  <rect x={x} y={y - h / 2} width={w} height={h} rx={r} fill={fill} />
)
const Line = ({ a, b, dash }: { a: Pt; b: Pt; dash?: string }) => <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeDasharray={dash} />
const Lens = ({ x, h, t }: { x: number; h: number; t: number }) => (
  <path d={`M${x} ${-h / 2} Q${x - t} 0 ${x} ${h / 2} L${x + t * 0.4} ${h / 2} Q${x + t} 0 ${x + t * 0.4} ${-h / 2} Z`} fill="var(--draw-glass)" />
)
const Axis = ({ x0, x1, y = 0 }: { x0: number; x1: number; y?: number }) => <g opacity=".55"><Line a={[x0, y]} b={[x1, y]} dash="9 3 2 3" /></g>

function CameraBack({ x, big }: { x: number; big: boolean }) {
  return big ? <g><Bar x={x} w={14} h={54} /><Bar x={x + 14} w={62} h={80} r={5} /><Bar x={x + 76} w={20} h={74} r={5} /></g> : <g><Bar x={x} w={26} h={31.7} /><Bar x={x + 26} w={32} h={62} r={4} /></g>
}

function refractor(i: StoreItem, cam?: StoreItem): Shape {
  const a = i.o.aperture_mm ?? 80
  const fl = i.o.focal_length_mm ?? a * 6
  const tube = fl * (i.x.design === 'flat-field' ? 0.86 : 0.74)
  const od = a * 1.16
  const shade = Math.min(tube * 0.3, a * 1.5)
  const foc = Math.max(46, a * 0.62)
  const end = tube + tube * 0.16
  const rail = od / 2 + a * 0.16
  return {
    box: [-shade * 0.55, -od * 0.86, cam ? end + 40 + 100 : end + 34, rail + 16],
    art: (
      <g>
        <Bar x={0} w={tube * 0.84} h={od} />
        <Bar x={-shade * 0.55} w={shade} h={od * 1.17} r={3} />
        <Lens x={a * 0.05} h={a} t={a * 0.1} />
        <path d={`M${tube * 0.84} ${-od / 2} L${tube * 0.9} ${-foc * 0.62} L${tube * 0.9} ${foc * 0.62} L${tube * 0.84} ${od / 2} Z`} fill="var(--draw-fill)" />
        <Bar x={tube * 0.9} w={tube * 0.13} h={foc * 1.24} r={3} />
        <Bar x={tube * 1.03} w={tube * 0.13} h={foc} />
        {i.x.design === 'flat-field' && <Lens x={tube * 0.8} h={a * 0.6} t={a * 0.07} />}
        <circle cx={tube * 0.965} cy={foc * 0.62 + 9} r={11} fill="var(--draw-paper)" /><circle cx={tube * 0.965} cy={foc * 0.62 + 9} r={5} fill="none" />
        {[0.36, 0.66].map((p) => <Bar key={p} x={tube * p - 9} w={18} h={od * 1.2} r={3} fill="var(--draw-paper)" />)}
        <rect x={tube * 0.27} y={od * 0.6} width={tube * 0.48} height={Math.max(8, a * 0.12)} rx={2} fill="var(--draw-paper)" />
        <Bar x={end} w={34} h={foc * 0.86} fill="var(--draw-paper)" />
        {cam && <CameraBack x={end + 34} big={isCooled(cam)} />}
        <Axis x0={-shade * 0.55} x1={cam ? end + 130 : end + 34} />
      </g>
    ),
    dims: [{ a: [-shade * 0.55, -a / 2], b: [-shade * 0.55, a / 2], label: `${n(a)} mm`, off: -20 }],
  }
}

function newtonian(i: StoreItem): Shape {
  const a = i.o.aperture_mm ?? 200
  const fl = i.o.focal_length_mm ?? a * 5
  const od = a * 1.17
  const L = fl * 0.92
  const top = L * 0.13
  return {
    box: [0, -od / 2 - a * 0.45, L + 18, od / 2 + a * 0.2],
    art: (
      <g>
        <Bar x={0} w={L} h={od} r={3} /><Bar x={0} w={a * 0.09} h={od * 1.05} /><Bar x={L - a * 0.1} w={a * 0.1 + 14} h={od * 1.05} />
        <path d={`M${L - a * 0.16} ${-a / 2} Q${L - a * 0.05} 0 ${L - a * 0.16} ${a / 2} L${L - a * 0.03} ${a / 2} L${L - a * 0.03} ${-a / 2} Z`} fill="var(--draw-glass)" />
        <g opacity=".5"><Line a={[0, -a / 2]} b={[L - a * 0.14, -a / 2]} dash="4 4" /><Line a={[0, a / 2]} b={[L - a * 0.14, a / 2]} dash="4 4" /><Line a={[L - a * 0.14, -a / 2]} b={[top, 0]} dash="4 4" /><Line a={[L - a * 0.14, a / 2]} b={[top, 0]} dash="4 4" /></g>
        <line x1={top - a * 0.12} y1={a * 0.13} x2={top + a * 0.12} y2={-a * 0.13} strokeWidth="3" />
        <rect x={top - 30} y={-od / 2 - 26} width={60} height={26} rx={2} fill="var(--draw-paper)" /><rect x={top - 24} y={-od / 2 - a * 0.42} width={48} height={a * 0.42 - 26} fill="var(--draw-paper)" />
        {[0.38, 0.68].map((p) => <Bar key={p} x={L * p - 13} w={26} h={od * 1.1} r={3} fill="var(--draw-paper)" />)}
        <rect x={L * 0.3} y={od * 0.55} width={L * 0.46} height={a * 0.07} rx={2} fill="var(--draw-paper)" />
      </g>
    ),
    dims: [{ a: [0, -a / 2], b: [0, a / 2], label: `${n(a)} mm`, off: -20 }],
  }
}

function dobsonian(i: StoreItem): Shape {
  const a = i.o.aperture_mm ?? 200
  const L = (i.o.focal_length_mm ?? a * 6) * 0.95
  const od = a * 1.18
  const rad = (56 * Math.PI) / 180
  const up = L * 0.6
  const [c, s] = [Math.cos(rad), Math.sin(rad)]
  const boxH = L * 0.4 * s + a * 0.55
  const bw = od * 1.6
  const truss = i.tags.includes('truss')
  return {
    box: [-Math.max(bw / 2, up * c + od * 0.5), -up * s - od * 0.45, bw * 0.62, boxH + a * 0.16],
    art: (
      <g>
        <g transform={`rotate(56)`}>
          {truss ? (
            <g><Bar x={-up} w={L * 0.14} h={od} /><Bar x={L * 0.12} w={L * 0.28} h={od} /><Line a={[-up + L * 0.14, -od / 2]} b={[L * 0.12, 0]} /><Line a={[-up + L * 0.14, 0]} b={[L * 0.12, -od / 2]} /><Line a={[-up + L * 0.14, od / 2]} b={[L * 0.12, 0]} /><Line a={[-up + L * 0.14, 0]} b={[L * 0.12, od / 2]} /></g>
          ) : <Bar x={-up} w={L} h={od} r={3} />}
          <Bar x={-up} w={a * 0.08} h={od * 1.05} /><Bar x={L * 0.4 - a * 0.1} w={a * 0.14} h={od * 1.05} />
          <rect x={-up + L * 0.06} y={-od / 2 - a * 0.26} width={56} height={a * 0.26} rx={2} fill="var(--draw-paper)" />
        </g>
        <path d={`M${-bw / 2} ${boxH} L${-bw / 2} ${boxH * 0.42} L${-od * 0.36} ${-od * 0.12} L${od * 0.36} ${-od * 0.12} L${bw / 2} ${boxH * 0.42} L${bw / 2} ${boxH} Z`} fill="var(--draw-paper)" />
        <circle cx="0" cy="0" r={a * 0.2} fill="var(--draw-fill)" /><circle cx="0" cy="0" r={a * 0.07} fill="var(--draw-paper)" />
        <rect x={-bw * 0.55} y={boxH} width={bw * 1.1} height={a * 0.07} rx={2} fill="var(--draw-fill)" />
        {[-0.44, 0.44].map((p) => <rect key={p} x={bw * p - 12} y={boxH + a * 0.07} width={24} height={a * 0.08} rx={2} fill="var(--draw-fill)" />)}
      </g>
    ),
    dims: [{ a: [-up * c - (od / 2) * s, -up * s + (od / 2) * c], b: [-up * c + (od / 2) * s, -up * s - (od / 2) * c], label: `${n(a)} mm`, off: -14 }],
  }
}

function catadioptric(i: StoreItem, cam?: StoreItem): Shape {
  const a = i.o.aperture_mm ?? 200
  const od = a * 1.14
  const rc = i.x.design === 'rc'
  const L = a * (i.x.design === 'maksutov' ? 2.1 : rc ? 2.4 : 1.95)
  return {
    box: [-6, -od * 0.56, cam ? L + a * 0.24 + 130 : L + a * 0.42, od * 0.66],
    art: (
      <g>
        <Bar x={0} w={L} h={od} r={3} /><Bar x={-6} w={a * 0.12} h={od * 1.07} /><Bar x={L - a * 0.12} w={a * 0.2} h={od * 1.07} r={5} />
        {!rc && <Lens x={a * 0.05} h={a} t={i.x.design === 'maksutov' ? a * 0.09 : a * 0.03} />}
        <Bar x={a * 0.05} w={a * 0.1} h={a * 0.36} fill="var(--draw-paper)" />
        <Bar x={L * 0.42} w={L * 0.54} h={a * 0.24} fill="var(--draw-paper)" />
        <path d={`M${L - a * 0.2} ${-a / 2} Q${L - a * 0.08} 0 ${L - a * 0.2} ${a / 2}`} fill="none" />
        <g opacity=".5"><Line a={[0, -a / 2]} b={[L - a * 0.18, -a / 2]} dash="4 4" /><Line a={[L - a * 0.18, -a / 2]} b={[a * 0.15, -a * 0.13]} dash="4 4" /><Line a={[0, a / 2]} b={[L - a * 0.18, a / 2]} dash="4 4" /><Line a={[L - a * 0.18, a / 2]} b={[a * 0.15, a * 0.13]} dash="4 4" /></g>
        <Bar x={L + a * 0.08} w={a * 0.16} h={a * 0.32} fill="var(--draw-paper)" />
        {!cam && <Bar x={L + a * 0.24} w={a * 0.18} h={a * 0.24} fill="var(--draw-paper)" />}
        {cam && <CameraBack x={L + a * 0.24} big={isCooled(cam)} />}
        <rect x={L * 0.06} y={od * 0.54} width={L * 0.88} height={a * 0.08} rx={2} fill="var(--draw-paper)" />
        <Axis x0={-6} x1={L + a * 0.42} />
      </g>
    ),
    dims: [{ a: [-6, -a / 2], b: [-6, a / 2], label: `${n(a)} mm`, off: -20 }],
  }
}

function smart(i: StoreItem): Shape {
  const a = i.o.aperture_mm ?? 50
  const h = Math.max(150, a * 2.6)
  const w = a * 1.9
  return {
    box: [-w, -h * 0.62, w, h * 1.05],
    art: (
      <g>
        <g transform={`rotate(-24)`}><rect x={-w * 0.42} y={-h * 0.52} width={w * 0.84} height={h * 0.86} rx={a * 0.3} fill="var(--draw-fill)" /><circle cx="0" cy={-h * 0.26} r={a / 2 + 5} fill="var(--draw-paper)" /><circle cx="0" cy={-h * 0.26} r={a / 2} fill="var(--draw-glass)" /></g>
        <path d={`M${w * 0.42} ${-h * 0.12} h${w * 0.24} v${h * 0.62} h${-w * 1.1} v${-h * 0.16} h${w * 0.86} Z`} fill="var(--draw-paper)" />
        <circle cx={w * 0.54} cy="0" r={a * 0.14} fill="var(--draw-fill)" />
        <rect x={-w * 0.36} y={h * 0.5} width={w * 0.94} height={h * 0.07} rx={3} fill="var(--draw-fill)" />
        <path d={`M${w * 0.1} ${h * 0.57} v${h * 0.12} M${w * 0.1} ${h * 0.62} L${-w * 0.62} ${h} M${w * 0.1} ${h * 0.62} L${w * 0.82} ${h} M${w * 0.1} ${h * 0.66} L${w * 0.14} ${h * 1.03}`} fill="none" strokeWidth="4" />
      </g>
    ),
    schematic: true,
  }
}

function tripodLegs(y: number, spread: number, h: number) {
  return (
    <g>
      <path d={`M-22 ${y} L${-spread} ${y + h} h16 L-6 ${y} Z M22 ${y} L${spread} ${y + h} h-16 L6 ${y} Z M-7 ${y} L-6 ${y + h * 0.96} h12 L7 ${y} Z`} fill="var(--draw-paper)" />
      <Line a={[-spread * 0.55, y + h * 0.52]} b={[spread * 0.55, y + h * 0.52]} />
      <rect x="-40" y={y - 10} width="80" height="18" rx="3" fill="var(--draw-fill)" />
    </g>
  )
}

function mount(i: StoreItem): Shape {
  const d = i.o.mount_drive ?? ''
  const wave = /harmonic|strain/i.test(d)
  const altaz = /alt.?az/i.test(d)
  const legs = i.x.tripodIncluded !== false
  const s = 1 + Math.min(1, (i.o.head_weight_lbs ?? 12) / 60)
  const base = 130 * s
  const h = legs ? 420 : 24
  const head = altaz ? (
    <g><rect x={-34 * s} y={base - 110 * s} width={68 * s} height={96 * s} rx={8} fill="var(--draw-fill)" /><rect x={-52 * s} y={base - 178 * s} width={52 * s} height={100 * s} rx={10} fill="var(--draw-paper)" /><circle cx={-26 * s} cy={base - 146 * s} r={18 * s} fill="var(--draw-fill)" /><rect x={-70 * s} y={base - 182 * s} width={16 * s} height={72 * s} rx={2} fill="var(--draw-fill)" /></g>
  ) : (
    <g>
      <path d={`M${-30 * s} ${base - 12} L${-24 * s} ${base - 58 * s} L${30 * s} ${base - 58 * s} L${34 * s} ${base - 12} Z`} fill="var(--draw-paper)" />
      <g transform={`translate(0 ${base - 82 * s}) rotate(-40)`}>
        <rect x={-70 * s} y={-27 * s} width={124 * s} height={54 * s} rx={7} fill="var(--draw-fill)" />
        <Axis x0={-104 * s} x1={104 * s} />
        <g>
          <rect x={50 * s} y={-(wave ? 48 : 66) * s} width={48 * s} height={(wave ? 96 : 106) * s} rx={7} fill="var(--draw-paper)" />
          <rect x={44 * s} y={-(wave ? 66 : 84) * s} width={60 * s} height={18 * s} rx={2} fill="var(--draw-fill)" />
          {!wave && <g><rect x={71 * s} y={40 * s} width={7} height={140 * s} fill="var(--draw-paper)" />{!/tracker/i.test(d) && <rect x={48 * s} y={92 * s} width={52 * s} height={26 * s} rx={4} fill="var(--draw-fill)" />}<rect x={48 * s} y={126 * s} width={52 * s} height={26 * s} rx={4} fill="var(--draw-fill)" /></g>}
        </g>
      </g>
    </g>
  )
  return { box: [-150 * s, base - 215 * s, 185 * s, base + h], art: <g>{legs ? tripodLegs(base, 190, h) : <rect x={-44} y={base - 12} width={88} height={18} rx={3} fill="var(--draw-fill)" />}{head}</g>, schematic: true }
}

function camera(i: StoreItem): Shape {
  const big = isCooled(i)
  const r = big ? 45 : 31
  const hole = Math.max((diagonal(i) ?? 10) / 2 + 3, big ? 21 : 10)
  const [sw, sh] = i.x.sensor ?? [11, 7]
  const side = big ? 86 : 48
  const x0 = r + 34
  return {
    box: [-r - 6, -r - 6, x0 + side + 24, r + 6],
    art: (
      <g>
        <circle r={r} fill="var(--draw-fill)" /><circle r={hole + 5} fill="var(--draw-paper)" /><circle r={hole} fill="var(--draw-fill)" />
        {[45, 135, 225, 315].map((d) => <circle key={d} cx={Math.cos((d * Math.PI) / 180) * r * 0.84} cy={Math.sin((d * Math.PI) / 180) * r * 0.84} r="1.8" fill="var(--draw-paper)" />)}
        <rect x={-sw / 2} y={-sh / 2} width={sw} height={sh} fill="var(--draw-glass)" />
        <g transform={`translate(${x0} 0)`}>
          <Bar x={0} w={big ? 9 : 22} h={big ? hole * 2 + 8 : 31.7} />
          <Bar x={big ? 9 : 22} w={side - (big ? 28 : 22)} h={r * 2} r={3} />
          {big && <g><Bar x={side - 19} w={19} h={r * 1.86} r={3} />{[0, 1, 2, 3].map((k) => <Line key={k} a={[side - 15 + k * 4, -r * 0.7]} b={[side - 15 + k * 4, r * 0.7]} />)}</g>}
          <g opacity=".7"><Line a={[i.o.flange_distance_mm ?? 17.5, -r + 8]} b={[i.o.flange_distance_mm ?? 17.5, r - 8]} dash="3 3" /></g>
          <Bar x={side} w={7} h={16} fill="var(--draw-paper)" />
        </g>
      </g>
    ),
    // Measured outside the housing, so the figures never sit on the drawing.
    dims: i.x.sensor ? [{ a: [-sw / 2, r], b: [sw / 2, r], label: `${n(sw)} mm`, off: 12 }, { a: [-r, -sh / 2], b: [-r, sh / 2], label: `${n(sh)} mm`, off: -10 }] : undefined,
  }
}

const MM = { '1.25"': 28.5, '36 mm': 36, '2"': 48 } as const

function filter(i: StoreItem): Shape {
  const sizes = (i.x.filterSizes ?? ['2"']).map((s) => MM[s]).sort((a, b) => b - a)
  let x = 0
  const at = sizes.map((d) => { const c = x + d / 2 + 2; x += d + 12; return c })
  const max = sizes[0]
  return {
    box: [-2, -max / 2 - 4, x + 6, max / 2 + 4],
    art: (
      <g>
        {sizes.map((d, k) => <g key={d} transform={`translate(${at[k]} 0)`}><circle r={d / 2} fill="var(--draw-fill)" />{d !== 36 && <circle r={d / 2 - 2} fill="var(--draw-paper)" />}<circle r={d / 2 - (d === 36 ? 0.8 : 3.4)} fill="var(--draw-glass)" /><path d={`M${-d * 0.24} ${-d * 0.1} L${-d * 0.06} ${-d * 0.27}`} opacity=".6" /></g>)}
        <Bar x={x - 4} w={8} h={max} fill="var(--draw-paper)" r={1} />
      </g>
    ),
    dims: [{ a: [at[0] - max / 2, max / 2], b: [at[0] + max / 2, max / 2], label: `${n(max)} mm`, off: 18 }],
  }
}

/** Rings, drawers and other parts whose length along the light path is the point. */
function ring(i: StoreItem, od: number, len: number, extra?: ReactNode, lens = false): Shape {
  return {
    box: [-6, -od / 2 - 8, len + 8, od / 2 + 8],
    art: (
      <g>
        <Bar x={0} w={len} h={od} r={1.5} /><Bar x={-4} w={4} h={od * 0.86} fill="var(--draw-paper)" r={0.5} />
        {Array.from({ length: Math.min(14, Math.max(2, Math.round(len / 2))) }, (_, k, c = Math.min(14, Math.max(2, Math.round(len / 2)))) => <Line key={k} a={[(len * (k + 0.5)) / c, od / 2 - 7]} b={[(len * (k + 0.5)) / c, od / 2 - 2]} />)}
        {lens && <g><Lens x={len * 0.24} h={od * 0.72} t={len * 0.12} /><Lens x={len * 0.6} h={od * 0.72} t={len * 0.1} /></g>}
        {extra}
        <Axis x0={-6} x1={len + 8} />
      </g>
    ),
    dims: i.o.optical_path_length_mm ? [{ a: [0, od / 2], b: [len, od / 2], label: `${n(len)} mm`, off: 18 }] : undefined,
  }
}

function wheel(i: StoreItem): Shape {
  const d = MM[i.x.filterSizes?.at(-1) ?? '2"']
  const holes = Number(/(\d+)\s*(?:×|x|-position)/i.exec(i.title)?.[1] ?? 7)
  const ringR = (d + 7) / (2 * Math.sin(Math.PI / holes))
  const r = ringR + d / 2 + 9
  return {
    box: [-r - 2, -r - 2, r + 34, r + 2],
    art: (
      <g><circle r={r} fill="var(--draw-fill)" />{Array.from({ length: holes }, (_, k) => { const t = (k / holes) * 2 * Math.PI - Math.PI / 2; return <circle key={k} cx={Math.cos(t) * ringR} cy={Math.sin(t) * ringR} r={d / 2} fill={k ? 'var(--draw-paper)' : 'var(--draw-glass)'} /> })}<circle r="6" fill="var(--draw-paper)" /><Bar x={r + 12} w={i.o.optical_path_length_mm ?? 20} h={r * 2} fill="var(--draw-paper)" /></g>
    ),
  }
}

function eyepiece(i: StoreItem): Shape {
  const two = i.x.barrel?.length === 1 && i.x.barrel[0] === '2"'
  const b = two ? 50.8 : 31.7
  return {
    box: [-46, -78, 46, 78],
    art: <g><path d="M-28 -72 h56 l4 12 v20 h-64 v-20 Z" fill="var(--draw-paper)" /><rect x="-32" y="-40" width="64" height="72" rx="3" fill="var(--draw-fill)" />{Array.from({ length: 9 }, (_, k) => <line key={k} x1={-28 + k * 7} x2={-28 + k * 7} y1="-26" y2="4" />)}<rect x={-b / 2} y="32" width={b} height="38" rx="1.5" fill="var(--draw-paper)" /><line x1={-b / 2} x2={b / 2} y1="46" y2="46" /><ellipse cx="0" cy="-72" rx="16" ry="3" fill="var(--draw-glass)" /></g>,
    dims: [{ a: [-b / 2, 70], b: [b / 2, 70], label: two ? '2"' : '1.25"', off: 16 }],
  }
}

function wedge(): Shape {
  return {
    box: [-70, -78, 74, 60], schematic: true,
    art: <g><path d="M-30 -40 h64 v26 l-44 58 h-20 Z" fill="var(--draw-fill)" /><rect x="-66" y="-36" width="38" height="50" rx="2" fill="var(--draw-paper)" /><path d="M-16 24 L22 -26 L22 24 Z" fill="var(--draw-glass)" /><rect x="-14" y="-74" width="34" height="34" rx="2" fill="var(--draw-paper)" /><path d="M-66 -11 H4 V-74" fill="none" strokeDasharray="5 4" /><path d="M4 -11 L44 8" fill="none" strokeDasharray="5 4" /><rect x="34" y="-10" width="14" height="36" rx="2" fill="var(--draw-paper)" /></g>,
  }
}

function boxy(i: StoreItem): Shape {
  const battery = i.o.battery_capacity_wh
  const s = battery ? Math.cbrt(battery / 96) : 1
  const [w, h] = battery ? [150 * s, 92 * s] : i.kind === 'controller' ? [90, 62] : [118, 54]
  return {
    box: [-w / 2 - 8, -h / 2 - 22, w / 2 + (battery ? 8 : 34), h / 2 + 14], schematic: true,
    art: (
      <g>
        {battery ? <path d={`M${-w * 0.22} ${-h / 2} v-10 q0 -6 6 -6 h${w * 0.44 - 12} q6 0 6 6 v10`} fill="none" strokeWidth="3" /> : i.kind === 'controller' ? <path d="M36 -31 v-20 M36 -51 l-6 0" fill="none" strokeWidth="3" /> : <path d={`M${w / 2} 0 q22 0 22 -20 t14 -18`} fill="none" strokeWidth="2.5" />}
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="7" fill="var(--draw-fill)" />
        <rect x={-w / 2 + 7} y={-h / 2 + 7} width={w - 14} height={h - 14} rx="3" fill="var(--draw-paper)" />
        {[0, 1, 2, 3].map((k) => <circle key={k} cx={-w * 0.3 + k * w * 0.2} cy={h * 0.14} r={Math.min(7, h * 0.11)} fill="var(--draw-fill)" />)}
        {[0, 1, 2].map((k) => <rect key={k} x={-w * 0.3 + k * 12} y={-h * 0.24} width="8" height="4" fill="var(--draw-glass)" />)}
      </g>
    ),
  }
}

function front(i: StoreItem): Shape {
  const mask = i.tags.includes('bahtinov')
  return {
    box: [-62, -62, 82, 62], schematic: true,
    art: (
      <g><circle r="58" fill="var(--draw-fill)" /><circle r="50" fill={mask ? 'var(--draw-paper)' : 'var(--draw-glass)'} />
        {mask && <g><line x1="0" x2="0" y1="-50" y2="50" strokeWidth="4" />{[-36, -26, -16, -6, 6, 16, 26, 36].map((y) => <g key={y}><line x1="0" x2={Math.sqrt(2500 - y * y)} y1={y} y2={y} strokeWidth="2.5" /><line x1="0" x2={-Math.sqrt(2500 - y * y) * 0.92} y1={y} y2={y + (y < 0 ? -9 : 9)} strokeWidth="2.5" /></g>)}</g>}
        {!mask && <path d="M-28 -14 Q-6 -34 16 -26 M-34 8 Q-8 -10 30 -8" fill="none" opacity=".5" />}
        <Bar x={68} w={12} h={116} fill="var(--draw-paper)" /></g>
    ),
  }
}

function small(i: StoreItem): Shape {
  const t = i.tags
  if (t.includes('case')) return { box: [-100, -46, 100, 46], schematic: true, art: <g><path d="M-26 -36 v-6 q0 -4 5 -4 h42 q5 0 5 4 v6" fill="none" strokeWidth="3" /><rect x="-96" y="-36" width="192" height="78" rx="10" fill="var(--draw-fill)" /><line x1="-96" x2="96" y1="0" y2="0" strokeDasharray="6 3" /><rect x="-8" y="-6" width="16" height="12" rx="2" fill="var(--draw-paper)" /></g> }
  if (t.some((x) => /eclipse|red-light|solar-binoculars/.test(x))) return { box: [-74, -34, 74, 34], schematic: true, art: <g><path d="M-70 -18 h140 v18 q0 24 -30 24 h-14 q-14 0 -20 -16 h-12 q-6 16 -20 16 h-14 q-30 0 -30 -24 Z" fill="var(--draw-fill)" /><rect x="-58" y="-9" width="40" height="22" rx="6" fill="var(--draw-glass)" /><rect x="18" y="-9" width="40" height="22" rx="6" fill="var(--draw-glass)" /></g> }
  if (t.includes('dew-heater')) return { box: [-90, -36, 90, 36], schematic: true, art: <g><rect x="-84" y="-14" width="150" height="28" rx="4" fill="var(--draw-fill)" /><path d="M-76 0 q6 -12 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0" fill="none" /><rect x="40" y="-14" width="26" height="28" fill="var(--draw-paper)" /><path d="M-84 0 q-6 0 -4 14 t10 18" fill="none" strokeWidth="2.5" /></g> }
  return { box: [-52, -40, 52, 40], schematic: true, art: <g><rect x="-46" y="-34" width="92" height="68" rx="6" fill="var(--draw-fill)" /><path d="M-46 -12 h92 M0 -34 v22" fill="none" /><rect x="-34" y="4" width="34" height="18" rx="2" fill="var(--draw-paper)" /></g> }
}

function shapeFor(i: StoreItem, cam?: StoreItem): Shape {
  const len = i.o.optical_path_length_mm
  const t = Number(/M(\d+)/.exec((i.o.thread_interface ?? []).join(' '))?.[1] ?? 48)
  switch (i.kind) {
    case 'scope':
      if (i.x.design === 'dobsonian') return dobsonian(i)
      if (i.x.design === 'newtonian') return newtonian(i)
      if (i.x.design === 'refractor' || i.x.design === 'flat-field' || !i.x.design) return refractor(i, cam)
      return catadioptric(i, cam)
    case 'solar-scope': case 'guide-scope': return refractor(i)
    case 'smart': return smart(i)
    case 'mount': return mount(i)
    case 'tripod': return { box: [-200, -14, 200, 470], art: tripodLegs(0, 190, 460), schematic: true }
    case 'camera': case 'guide-camera': return camera(i)
    case 'filter': return filter(i)
    case 'wheel': return wheel(i)
    case 'drawer': return ring(i, 86, len ?? 21, <g><rect x={(len ?? 21) * 0.24} y={-52} width={(len ?? 21) * 0.52} height={72} rx="1.5" fill="var(--draw-paper)" /><rect x={(len ?? 21) * 0.38} y={-24} width={(len ?? 21) * 0.24} height={40} fill="var(--draw-glass)" /></g>)
    case 'corrector': return { ...ring(i, Math.max(t + 14, 62), 64, undefined, true) }
    case 'spacer': case 'adapter': return ring(i, t + 8, len ?? 10)
    case 'rotator': return ring(i, t + 26, len ?? 16)
    case 'oag': return ring(i, t + 30, len ?? 16.5, <rect x={1} y={-(t + 30) / 2 - 32} width={(len ?? 16.5) - 2} height={32} rx="1.5" fill="var(--draw-paper)" />)
    case 'eyepiece': case 'barlow': case 'finder': case 'focuser': return eyepiece(i)
    case 'wedge': case 'diagonal': return wedge()
    case 'front-filter': return front(i)
    case 'power': case 'controller': return boxy(i)
    default: return i.tags.includes('bahtinov') ? front(i) : small(i)
  }
}

function Dimension({ a, b, label, off, size }: Dim & { size: number }) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const len = Math.hypot(dx, dy) || 1
  // Unit normal, turned so that a positive offset is below or to the right
  let [nx, ny] = [-dy / len, dx / len]
  if (ny < -0.01 || (Math.abs(ny) <= 0.01 && nx < 0)) [nx, ny] = [-nx, -ny]
  const p: Pt = [a[0] + nx * off, a[1] + ny * off]
  const q: Pt = [b[0] + nx * off, b[1] + ny * off]
  const vertical = Math.abs(dy) > Math.abs(dx)
  const mid: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
  return (
    <g stroke="var(--draw-dim)" strokeWidth="1">
      <line x1={a[0]} y1={a[1]} x2={p[0] + nx * Math.sign(off) * 4} y2={p[1] + ny * Math.sign(off) * 4} opacity=".5" />
      <line x1={b[0]} y1={b[1]} x2={q[0] + nx * Math.sign(off) * 4} y2={q[1] + ny * Math.sign(off) * 4} opacity=".5" />
      <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} />
      {[p, q].map((e, k) => <circle key={k} cx={e[0]} cy={e[1]} r="2" fill="var(--draw-dim)" stroke="none" />)}
      <text x={mid[0] + (vertical ? Math.sign(off) * 7 : 0)} y={mid[1] + (vertical ? 4 : off > 0 ? 15 : -7)} textAnchor={vertical ? (off > 0 ? 'start' : 'end') : 'middle'} stroke="none" fill="var(--draw-dim)" fontSize={size} fontWeight="600">{label}</text>
    </g>
  )
}

/** 1, 2 or 5 times a power of ten, close to a quarter of the drawing's width */
function niceLength(max: number) {
  const p = 10 ** Math.floor(Math.log10(max))
  return ([5, 2, 1].find((k) => k * p <= max) ?? 1) * p
}

export function Drawing({ item, camera: cam, detail = false, wide = false, plain = false, className }: { item: StoreItem; camera?: StoreItem; detail?: boolean; wide?: boolean; plain?: boolean; className?: string }) {
  const { small, width = 1000, height = 750 } = item.image ?? {}
  if (item.image && small && !plain) return <Photo photo={{ ...item.image, small, width, height }} eager={detail} sizes={detail ? '(min-width: 960px) 48vw, 100vw' : undefined} className={className} />
  if (item.image && !small) {
    // eslint-disable-next-line @next/next/no-img-element -- remote product photos come sized from the store's CDN
    return <img src={item.image.url} alt={item.image.alt} width={800} height={600} loading={detail ? 'eager' : 'lazy'} className={`size-full object-contain ${className ?? ''}`} />
  }
  const s = shapeFor(item, cam)
  const [x0, y0, x1, y1] = s.box
  const H = wide ? 176 : 300
  const [padX, padY] = wide ? [44, 24] : detail ? [70, 52] : [34, 34]
  const k = Math.min((W - padX * 2) / (x1 - x0), (H - padY * 2) / (y1 - y0))
  const tx = W / 2 + (wide ? 16 : detail ? 12 : 0) - ((x0 + x1) / 2) * k
  const ty = H / 2 - ((y0 + y1) / 2) * k - (detail && !wide ? 6 : wide ? 4 : 0)
  const map = ([x, y]: Pt): Pt => [tx + x * k, ty + y * k]
  const bar = niceLength((W * 0.26) / k)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`drawing size-full ${className ?? ''}`} role="img" aria-label={`Line drawing of the ${item.title}`}>
      <g transform={`translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${k.toFixed(4)})`} stroke="var(--draw-ink)" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" className="drawing-art">{s.art}</g>
      {detail && s.dims?.map((d) => <Dimension key={d.label + d.off} {...d} size={wide ? 9 : 12} a={map(d.a)} b={map(d.b)} />)}
      {detail && !s.schematic && (
        <g stroke="var(--draw-dim)" fill="var(--draw-dim)"><path d={`M20 ${H - 16} v-6 M20 ${H - 19} h${bar * k} M${20 + bar * k} ${H - 16} v-6`} fill="none" /><text x={28 + bar * k} y={H - 14.5} stroke="none" fontSize={wide ? 9 : 11}>{n(bar)} mm</text></g>
      )}
    </svg>
  )
}

/** Honest label for what the picture is. */
export const drawingNote = (i: StoreItem) => (i.image && !i.image.small ? null : shapeFor(i).schematic ? 'Schematic drawing, not to scale' : 'Drawn from the listed dimensions. Styling is schematic.')
