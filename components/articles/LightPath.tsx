// The path of starlight as one tall drawing: sky, telescope, camera, eye. The index shows all of it, an article shows its own slice.
import { useId } from 'react'
import type { StopId } from '@/lib/articles/stops'

export const SLICE: Record<StopId, [number, number]> = { sky: [0, 300], telescope: [300, 270], camera: [570, 160], eye: [730, 170] }

/** Where on the path each article's trouble happens. */
export const PINS: Record<string, [number, number]> = {
  'airglow-sky-brightness': [92, 62], 'moonlight-astrophotography': [306, 122], 'twinkling-vs-seeing': [120, 170], 'atmospheric-dispersion': [232, 214], 'big-telescope-bad-seeing': [128, 262],
  'central-obstruction': [180, 356], 'curved-spider-vanes': [142, 372], 'collimation-off-axis': [218, 420], 'mirror-cooling': [148, 490], 'mirror-smoothness': [214, 517],
  'narrowband-filters-fast-telescopes': [214, 602], 'lucky-imaging': [180, 640], 'drizzle-integration': [150, 692], 'blinking-pixels-cmos': [212, 692],
  'magnification-for-faint-objects': [180, 762], 'red-light-night-vision': [120, 800], 'why-nebulae-look-gray': [180, 868], 'averted-vision': [226, 850],
}

const wave = (y: number, x0: number, x1: number, a: number) => {
  let d = `M${x0} ${y}`
  for (let x = x0; x < x1; x += 24) d += `q6 ${-a} 12 0t12 0`
  return d
}

export function LightPath({ slice, hot, children, className = '' }: { slice?: StopId; hot?: string; children?: React.ReactNode; className?: string }) {
  const [y, h] = slice ? SLICE[slice] : [0, 900]
  const id = useId() // several drawings share a page, and a hidden one cannot lend its gradients
  const pin = hot ? PINS[hot] : undefined
  return (
    <svg viewBox={`0 ${y} 360 ${h}`} className={`lightpath ${className}`} aria-hidden>
      <defs>
        <linearGradient id={`${id}fade`}><stop offset="0" stopColor="#0c1324" /><stop offset="1" stopColor="#0c1324" stopOpacity="0" /></linearGradient>
        <linearGradient id={`${id}air`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#060913" /><stop offset="0.55" stopColor="#0b1838" /><stop offset="1" stopColor="#1b356f" /></linearGradient>
        <linearGradient id={`${id}glow`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5fd39a" stopOpacity="0" /><stop offset="0.5" stopColor="#5fd39a" stopOpacity="0.42" /><stop offset="1" stopColor="#5fd39a" stopOpacity="0" /></linearGradient>
        <radialGradient id={`${id}moon`}><stop offset="0" stopColor="#f4ecd2" stopOpacity="0.5" /><stop offset="1" stopColor="#f4ecd2" stopOpacity="0" /></radialGradient>
      </defs>
      <rect x="-200" width="760" height="300" fill={`url(#${id}air)`} />
      <rect x="-200" y="300" width="760" height="600" fill="#0c1324" />
      {/* Sky */}
      {[[40, 20], [96, 34], [150, 14], [232, 26], [318, 18], [340, 60], [22, 92], [306, 44]].map(([x, s]) => <circle key={x} cx={x} cy={s} r={x % 4 ? 1 : 1.6} fill="#dbe6ff" />)}
      <rect x="-200" y="40" width="760" height="44" fill={`url(#${id}glow)`} />
      <circle cx="306" cy="122" r="46" fill={`url(#${id}moon)`} /><circle cx="306" cy="122" r="15" fill="#efe6c8" /><circle cx="301" cy="118" r="3.5" fill="#d8cca6" /><circle cx="311" cy="127" r="2.5" fill="#d8cca6" />
      <g fill="none" stroke="#7fa2ef" strokeWidth="1.4" opacity="0.75"><path d={wave(164, -192, 540, 9)} /><path d={wave(176, -180, 540, 9)} /></g>
      <g fill="none" stroke="#f3a35b" strokeWidth="1.4" opacity="0.7"><path d={wave(258, -192, 540, 13)} /><path d={wave(272, -180, 540, 13)} /></g>
      <path d="M-200 300V284q60 8 110 4t90 0q40-14 82-6t88 2 92-3 98 3 100-2 100 0v18z" fill="#0c1324" />
      {/* Starlight: parallel until the main mirror, then up to the small mirror and back down through the hole */}
      <g fill="none" stroke="#e9f0ff" strokeWidth="1.3" strokeLinejoin="round">
        <path d="M136 0V164q3 8 0 16V256q-4 9 0 18V510L168 352L180 640" /><path d="M224 0V164q3 8 0 16V256q-4 9 0 18V510L192 352L180 640" />
        <path d="M136 0V164q3 8 0 16V256q-4 9 0 18V510" opacity="0.5" />
      </g>
      {/* Telescope */}
      <g stroke="#8fb0ff" strokeWidth="1.6" fill="none"><path d="M118 326V532M242 326V532" /><path d="M118 346H162M198 346H242" strokeWidth="2.4" /></g>
      <rect x="162" y="340" width="36" height="9" rx="2" fill="#3f66c4" stroke="#a9c2ff" />
      <path d="M124 510q24 9 46 10v12h-46zM236 510q-24 9-46 10v12h46z" fill="#3f66c4" stroke="#a9c2ff" />
      <g fill="none" stroke="#f3a35b" strokeWidth="1.3" opacity="0.85">{[150, 162, 198, 210].map((x) => <path key={x} d={`M${x} 502q-5-7 0-13t0-13`} />)}</g>
      {/* Camera */}
      <rect x="130" y="596" width="100" height="9" rx="2" fill="#a8455a" stroke="#f0a3b2" />
      <g stroke="#a9c2ff" fill="#14234a">{Array.from({ length: 10 }, (_, i) => <rect key={i} x={130 + i * 10} y="686" width="10" height="12" />)}</g>
      <rect x="122" y="698" width="116" height="10" rx="2" fill="#26396b" />
      <path d="M180 640L140 686M180 640L220 686" stroke="#e9f0ff" strokeWidth="1.3" fill="none" />
      {/* Eye */}
      <circle cx="180" cy="818" r="56" fill="#14234a" stroke="#a9c2ff" strokeWidth="1.6" />
      <path d="M150 771q30-26 60 0" fill="#0c1734" stroke="#a9c2ff" strokeWidth="1.6" />
      <ellipse cx="180" cy="784" rx="22" ry="8" fill="#3f66c4" stroke="#a9c2ff" />
      <path d="M134 838a52 52 0 0 0 92 0" fill="none" stroke="#f3a35b" strokeWidth="3" />
      <path d="M170 736V782L180 868L190 782V736" stroke="#e9f0ff" strokeWidth="1.3" fill="none" />
      {!slice && (
        <g className="lp-label"><text x="-8" y="58">90 km up</text><text x="-8" y="152">10 km up</text><text x="-8" y="243">Ground</text></g>
      )}
      {pin && <><circle cx={pin[0]} cy={pin[1]} r="13" fill="none" stroke="#fff" strokeWidth="1.6" /><circle cx={pin[0]} cy={pin[1]} r="5" fill="#fff" /></>}
      {children}
      <rect x="-561" width="150" height="900" transform="scale(-1 1)" fill={`url(#${id}fade)`} />
      <rect x="-201" width="150" height="900" fill={`url(#${id}fade)`} />
    </svg>
  )
}
