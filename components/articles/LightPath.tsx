// The path of starlight as one tall drawing. The index scrolls along it as you read, and shows one slice at each stop on a phone.
import { useId } from 'react'
import type { StopId } from '@/lib/articles/stops'

export const SLICE: Record<StopId, [number, number]> = { sky: [0, 300], telescope: [300, 270], camera: [570, 160], computer: [730, 170], eye: [900, 170], mount: [1070, 210], field: [1280, 180], sun: [1460, 220] }
export const LENGTH = 1680

/** Where on the path each article's trouble happens. */
export const PINS: Record<string, [number, number]> = {
  'airglow-sky-brightness': [92, 62], 'moonlight-astrophotography': [306, 122], 'twinkling-vs-seeing': [120, 170], 'atmospheric-dispersion': [232, 214], 'big-telescope-bad-seeing': [128, 262],
  'central-obstruction': [180, 356], 'curved-spider-vanes': [142, 372], 'collimation-off-axis': [218, 420], 'mirror-cooling': [148, 490], 'mirror-smoothness': [214, 517],
  'newtonian-collimation-mistakes': [118, 440], 'coma-corrector-f5': [242, 460], 'insulate-schmidt-cassegrain': [242, 390],
  'narrowband-filters-fast-telescopes': [214, 602], 'filter-thickness-backfocus': [146, 602], 'light-pollution-filters-led': [180, 588], 'lucky-imaging': [180, 640], 'sensor-tilt-or-backfocus': [122, 672], 'imx585-full-well': [150, 692], 'camera-cooling': [180, 706], 'blinking-pixels-cmos': [212, 692], 'swamp-read-noise': [240, 672], 'lrgb-city-galaxies': [238, 632],
  'skip-dark-frames': [132, 782], 'drizzle-integration': [228, 782], 'blurxterminator-order': [180, 806], 'siril-or-pixinsight': [180, 858],
  'magnification-for-faint-objects': [180, 932], 'city-exit-pupil': [212, 954], 'nebula-filters-city': [146, 954], 'eyepiece-kidney-beans': [112, 916], 'red-light-night-vision': [120, 970], 'why-nebulae-look-gray': [180, 1038], 'averted-vision': [226, 1020],
  'harmonic-mount-guiding': [180, 1134], 'telescope-balance': [232, 1112], 'guiding-numbers': [128, 1112], 'mount-encoders': [206, 1156], 'off-axis-guider-or-guide-scope': [256, 1088], 'polar-alignment-accuracy': [104, 1088], 'counterweight-free-tripod': [180, 1200], 'smart-telescope-eq-mode': [240, 1236],
  'voltage-drop': [148, 1398], 'dew-heater-banding': [92, 1350], 'rain-sensor-safety': [262, 1326], 'asiair-or-mini-pc': [222, 1404],
  'solar-heat-filters': [120, 1510], 'herschel-wedge-or-film': [180, 1490], 'calcium-k-telescope': [240, 1510], 'solar-etalon-tuning': [136, 1590], 'double-stack-solar': [228, 1580], 'newtons-rings': [180, 1632],
}

const wave = (y: number, x0: number, x1: number, a: number) => {
  let d = `M${x0} ${y}`
  for (let x = x0; x < x1; x += 24) d += `q6 ${-a} 12 0t12 0`
  return d
}

export function LightPath({ slice, hot, children, className = '' }: { slice?: StopId; hot?: string; children?: React.ReactNode; className?: string }) {
  const [y, h] = slice ? SLICE[slice] : [0, LENGTH]
  const id = useId() // several drawings share a page, and a hidden one cannot lend its gradients
  const pin = hot ? PINS[hot] : undefined
  return (
    <svg viewBox={`0 ${y} 360 ${h}`} className={`lightpath ${className}`} aria-hidden>
      <defs>
        <linearGradient id={`${id}fade`}><stop offset="0" stopColor="#0c1324" /><stop offset="1" stopColor="#0c1324" stopOpacity="0" /></linearGradient>
        <linearGradient id={`${id}air`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#060913" /><stop offset="0.55" stopColor="#0b1838" /><stop offset="1" stopColor="#1b356f" /></linearGradient>
        <linearGradient id={`${id}glow`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5fd39a" stopOpacity="0" /><stop offset="0.5" stopColor="#5fd39a" stopOpacity="0.42" /><stop offset="1" stopColor="#5fd39a" stopOpacity="0" /></linearGradient>
        <radialGradient id={`${id}moon`}><stop offset="0" stopColor="#f4ecd2" stopOpacity="0.5" /><stop offset="1" stopColor="#f4ecd2" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}sun`}><stop offset="0.6" stopColor="#f08a3c" stopOpacity="0.55" /><stop offset="1" stopColor="#f08a3c" stopOpacity="0" /></radialGradient>
      </defs>
      <rect x="-200" width="760" height="300" fill={`url(#${id}air)`} />
      <rect x="-200" y="300" width="760" height={LENGTH - 300} fill="#0c1324" />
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
      {/* Computer */}
      <path d="M180 710V748" stroke="#e9f0ff" strokeWidth="1.3" strokeDasharray="3 4" fill="none" />
      <rect x="104" y="748" width="152" height="94" rx="6" fill="#14234a" stroke="#a9c2ff" strokeWidth="1.6" />
      <path d="M116 828V822q12 0 18-34t10-34 10 40 24 26 66 6V828z" fill="#3f66c4" />
      <path d="M86 852H274l8 12H78z" fill="#26396b" stroke="#a9c2ff" strokeWidth="1.2" />
      {/* Eye */}
      <g transform="translate(0 170)">
      <circle cx="180" cy="818" r="56" fill="#14234a" stroke="#a9c2ff" strokeWidth="1.6" />
      <path d="M150 771q30-26 60 0" fill="#0c1734" stroke="#a9c2ff" strokeWidth="1.6" />
      <ellipse cx="180" cy="784" rx="22" ry="8" fill="#3f66c4" stroke="#a9c2ff" />
      <path d="M134 838a52 52 0 0 0 92 0" fill="none" stroke="#f3a35b" strokeWidth="3" />
      <path d="M170 736V782L180 868L190 782V736" stroke="#e9f0ff" strokeWidth="1.3" fill="none" />
      </g>
      {/* Mount and tripod */}
      <g stroke="#a9c2ff" strokeWidth="1.6">
        <g transform="rotate(-24 180 1112)"><rect x="92" y="1082" width="176" height="30" rx="4" fill="#14234a" /><rect x="262" y="1078" width="16" height="38" rx="3" fill="#3f66c4" /><rect x="112" y="1072" width="56" height="8" rx="3" fill="#26396b" /></g>
        <circle cx="180" cy="1134" r="21" fill="#3f66c4" /><circle cx="180" cy="1134" r="13" fill="none" strokeDasharray="3 3" />
        <path d="M168 1156H192V1176H168z" fill="#26396b" />
        <path d="M172 1176L112 1266M188 1176L248 1266M180 1176V1258" fill="none" strokeWidth="4" stroke="#7fa2ef" />
      </g>
      <path d="M-200 1270q190-8 380-2t380 2v10H-200z" fill="#14234a" />
      {/* Power, dew and rain */}
      <path d="M232 1330a18 18 0 0 1 4-35 24 24 0 0 1 45-4 18 18 0 0 1 8 39z" fill="#26396b" stroke="#a9c2ff" strokeWidth="1.4" />
      <path d="M244 1342l-5 14M260 1342l-5 14M276 1342l-5 14M252 1362l-5 14M268 1362l-5 14" stroke="#7fa2ef" strokeWidth="1.8" />
      <g fill="#7fa2ef">{[[78, 1326], [98, 1316], [112, 1336], [92, 1348]].map(([x, y]) => <path key={x} d={`M${x} ${y}q7 9 0 13q-7-4 0-13z`} />)}</g>
      <rect x="112" y="1380" width="72" height="42" rx="5" fill="#14234a" stroke="#a9c2ff" strokeWidth="1.6" /><path d="M124 1380v-7h12v7M160 1380v-7h12v7" fill="#f3a35b" />
      <path d="M130 1401h12M154 1401h12M160 1395v12" stroke="#e9f0ff" strokeWidth="2" />
      <path d="M184 1404h18" stroke="#f3a35b" strokeWidth="2.4" fill="none" /><rect x="202" y="1388" width="44" height="32" rx="4" fill="#3f66c4" stroke="#a9c2ff" />
      <path d="M-200 1426H560" stroke="#26396b" strokeWidth="2" />
      {/* Sun */}
      <circle cx="180" cy="1570" r="132" fill={`url(#${id}sun)`} /><circle cx="180" cy="1570" r="84" fill="#e8742c" stroke="#ffc27a" strokeWidth="2" />
      <path d="M112 1522q-30-26-4-42 8 20 24 24M258 1604q30 6 24 30-22-2-36-10" fill="none" stroke="#ffb066" strokeWidth="4" strokeLinecap="round" />
      <g stroke="#a8401a" strokeWidth="2.5" fill="none" strokeLinecap="round"><path d="M132 1548q22 12 44 0M192 1606q20-14 42 2M150 1618q14 8 26 2" /></g>
      <circle cx="206" cy="1546" r="7" fill="#7a2a10" /><circle cx="222" cy="1552" r="4" fill="#7a2a10" />
      {!slice && (
        <g className="lp-label"><text x="-8" y="58">90 km up</text><text x="-8" y="152">10 km up</text><text x="-8" y="243">Ground</text></g>
      )}
      {pin && <><circle cx={pin[0]} cy={pin[1]} r="13" fill="none" stroke="#fff" strokeWidth="1.6" /><circle cx={pin[0]} cy={pin[1]} r="5" fill="#fff" /></>}
      {children}
      <rect x="-561" width="150" height={LENGTH} transform="scale(-1 1)" fill={`url(#${id}fade)`} />
      <rect x="-201" width="150" height={LENGTH} fill={`url(#${id}fade)`} />
    </svg>
  )
}
