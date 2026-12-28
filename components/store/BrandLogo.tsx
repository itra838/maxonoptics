// Made-up logos for the made-up brands. Lettering and marks are drawn here as strokes, so there is no font to load
// and they take the text color of whatever they sit on.
import { useId } from 'react'

/** Letters live in a box 100 tall and `w` wide. `r` rounds the corners, `bar` sets the height of the crossbars. */
interface Face { w: number; r: number; bar: number; stroke: number; gap: number; cap?: 'round' | 'butt' | 'square'; join?: 'round' | 'miter'; slant?: number; openA?: boolean; openE?: boolean; archA?: boolean }

const ring = (w: number, h: number, r: number) => `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`

/** [path, width] of one capital */
function letter(c: string, f: Face): [string, number] {
  const { w, bar } = f
  const r = Math.min(f.r, w / 2, 50)
  const n = w * 0.84 // E, F, L and friends are narrower
  const m = w * 1.18
  const br = Math.min(f.r, bar / 2, (100 - bar) / 2)
  const bowl = (x: number, y0: number, y1: number) => { const k = Math.min(br, (y1 - y0) / 2); return `M0 ${y0}H${x - k}A${k} ${k} 0 0 1 ${x} ${y0 + k}V${y1 - k}A${k} ${k} 0 0 1 ${x - k} ${y1}H0` }
  switch (c) {
    case 'A': {
      if (f.archA) return [`M0 100V${r}A${r} ${r} 0 0 1 ${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V100M0 ${bar + 8}H${w}`, w]
      const y = 68
      const x = (w / 2) * (1 - y / 100)
      return [`M0 100L${w / 2} 0L${w} 100${f.openA ? '' : `M${x} ${y}H${w - x}`}`, w]
    }
    case 'B': return [`M0 0V100${bowl(n * 0.94, 0, bar)}${bowl(n, bar, 100)}`, n]
    case 'C': return [`M${w} ${Math.min(r, 24)}A${r} ${Math.min(r, 24)} 0 0 0 ${w - r} 0H${r}A${r} ${r} 0 0 0 0 ${r}V${100 - r}A${r} ${r} 0 0 0 ${r} 100H${w - r}A${r} ${Math.min(r, 24)} 0 0 0 ${w} ${100 - Math.min(r, 24)}`, w]
    case 'D': return [`M0 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${100 - r}A${r} ${r} 0 0 1 ${w - r} 100H0Z`, w]
    case 'E': return [f.openE ? `M0 0H${n}M0 ${bar}H${n}M0 100H${n}` : `M${n} 0H0V100H${n}M0 ${bar}H${n * 0.88}`, n]
    case 'F': return [`M${n} 0H0V100M0 ${bar}H${n * 0.86}`, n]
    case 'I': return ['M0 0V100', 0]
    case 'K': return [`M0 0V100M${w} 0L0 ${bar + 10}M${w * 0.34} ${(bar + 10) * 0.66}L${w} 100`, w]
    case 'L': return ['M0 0V100H' + n, n]
    case 'M': return [`M0 100V0L${m / 2} 72L${m} 0V100`, m]
    case 'N': return [`M0 100V0L${w} 100V0`, w]
    case 'O': return [ring(w, 100, r), w]
    case 'Q': return [`${ring(w, 100, r)}M${w * 0.62} 72L${w * 1.04} 110`, w]
    case 'R': return [`M0 100V0${bowl(n, 0, bar + 4)}M${n * 0.5} ${bar + 4}L${n} 100`, n]
    case 'S': { const k = Math.min(br, 24); return [`M${n} ${k * 0.8}A${k} ${k * 0.8} 0 0 0 ${n - k} 0H${k}A${k} ${k} 0 0 0 0 ${k}V${bar - k}A${k} ${k} 0 0 0 ${k} ${bar}H${n - k}A${k} ${k} 0 0 1 ${n} ${bar + k}V${100 - k}A${k} ${k} 0 0 1 ${n - k} 100H${k}A${k} ${k * 0.8} 0 0 1 0 ${100 - k * 0.8}`, n] }
    case 'T': return [`M0 0H${w}M${w / 2} 0V100`, w]
    case 'U': return [`M0 0V${100 - r}A${r} ${r} 0 0 0 ${r} 100H${w - r}A${r} ${r} 0 0 0 ${w} ${100 - r}V0`, w]
    case 'V': return [`M0 0L${w / 2} 100L${w} 0`, w]
    case 'W': return [`M0 0L${w * 0.36} 100L${w * 0.72} 14L${w * 1.08} 100L${w * 1.44} 0`, w * 1.44]
    case 'X': return [`M0 0L${w} 100M${w} 0L0 100`, w]
    default: return ['', w / 2]
  }
}

/** Pairs that leave a hole between them sit closer. */
const KERN: Record<string, number> = { RA: 0.6, TA: 0.45, AR: 0.8, KW: 0.7, RV: 0.75, LM: 0.85, FE: 0.9 }
const kern = (pair: string, f: Face) => (f.archA && pair.includes('A') ? 1 : (KERN[pair] ?? 1))

function set(word: string, f: Face) {
  let x = 0
  const parts = [...word].map((c, i) => {
    const [d, w] = letter(c, f)
    const at = x
    x += w + f.gap * kern(c + word[i + 1], f)
    if (i === word.length - 1) x = at + w
    return { d, at }
  })
  return { parts, width: x }
}

interface Look { face: Face; /** Height of the capitals in the finished logo */ cap: number; markW: number; space: number; mark: React.ReactNode; badge?: boolean; hide?: number[] }

const LOOKS: Record<string, Look> = {
  // A doublet lens with light passing through it
  velmora: {
    face: { w: 74, r: 50, bar: 50, stroke: 8.5, gap: 44, cap: 'butt', openA: true }, cap: 30, markW: 34, space: 17,
    mark: <g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round"><path d="M17 3C27 14 27 42 17 53C7 42 7 14 17 3Z" fill="currentColor" stroke="none" /><path d="M24 3C32 14 32 42 24 53" /><path d="M0 28H8M31 28H35" /></g>,
  },
  // Moorland under one bright star
  tarnfield: {
    face: { w: 58, r: 20, bar: 48, stroke: 21, gap: 38, cap: 'square', join: 'miter' }, cap: 28, markW: 52, space: 16,
    mark: <g fill="currentColor"><path d="M0 49L17 25L27 38L36 29L52 49Z" /><path d="M36 3C37 10 39 12 46 13C39 14 37 16 36 23C35 16 33 14 26 13C33 12 35 10 36 3Z" /></g>,
  },
  // A sensor with one lit pixel, read as a Q
  quorvane: {
    face: { w: 76, r: 27, bar: 50, stroke: 15, gap: 34, cap: 'round', join: 'round', openE: true, archA: true }, cap: 25, markW: 44, space: 15,
    mark: <g><path d="M40 27V16A8 8 0 0 0 32 8H12A8 8 0 0 0 4 16V36A8 8 0 0 0 12 44H23" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" /><rect x="29" y="33" width="15" height="15" rx="3.5" fill="currentColor" /></g>,
  },
  // The flexing inner ring of a strain-wave drive
  drexmoor: {
    face: { w: 52, r: 15, bar: 50, stroke: 20, gap: 36, cap: 'square', join: 'miter', slant: -11 }, cap: 33, markW: 46, space: 15,
    mark: <g fill="none" stroke="currentColor"><circle cx="23" cy="28" r="20.5" strokeWidth="5" strokeDasharray="5.2 2.86" /><ellipse cx="23" cy="28" rx="16" ry="11.5" strokeWidth="4.5" transform="rotate(-35 23 28)" /><circle cx="23" cy="28" r="4" fill="currentColor" stroke="none" /></g>,
  },
  // The O is the Sun inside its corona
  osterfell: {
    face: { w: 66, r: 50, bar: 46, stroke: 11, gap: 40, cap: 'round', join: 'round' }, cap: 28, markW: 41, space: 12, hide: [0],
    mark: <g><circle cx="22" cy="28" r="13" fill="currentColor" /><path d="M22 9.5A18.5 18.5 0 1 0 40.5 28" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /><path d="M29 11A18.5 18.5 0 0 1 39 21" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></g>,
  },
  // Two filters overlapping
  lumenwick: {
    face: { w: 62, r: 31, bar: 50, stroke: 12.5, gap: 30, cap: 'round', join: 'round' }, cap: 25, markW: 52, space: 14,
    mark: <g><circle cx="18" cy="28" r="16" fill="currentColor" opacity=".45" /><circle cx="34" cy="28" r="16" fill="none" stroke="currentColor" strokeWidth="3.4" /><path d="M26 14.2A16 16 0 0 1 26 41.8A16 16 0 0 1 26 14.2Z" fill="currentColor" /></g>,
  },
  // Cut out of a solid plate, like an engraved ring
  brackwater: {
    face: { w: 54, r: 14, bar: 48, stroke: 15, gap: 37, cap: 'square', join: 'miter', archA: true }, cap: 20, markW: 0, space: 0, badge: true, mark: null,
  },
}

/** `className` sets the size: give it a height and let the width follow, or the other way round. */
export function BrandLogo({ slug, name, className }: { slug: string; name: string; className?: string }) {
  const id = useId()
  const look = LOOKS[slug]
  // A brand we have not drawn a logo for shows its name in plain letters.
  if (!look) return <span className="text-center text-[22px] leading-tight font-[700]">{name}</span>
  const { face, cap, markW, space, mark, badge, hide = [] } = look
  const { parts, width } = set(name.toUpperCase(), face)
  const k = cap / 100
  const first = hide.length ? parts[hide.length].at : 0
  const pad = (face.stroke * k) / 2 + 1
  const lean = face.slant ? Math.tan((-face.slant * Math.PI) / 180) * cap : 0
  const x = badge ? 16 : markW + space
  const y = (56 - cap) / 2
  const total = x + (width - first) * k + lean + (badge ? 16 : pad)
  const word = (
    <g transform={`translate(${x} ${y})${face.slant ? ` translate(${lean} 0) skewX(${face.slant})` : ''} scale(${k}) translate(${-first} 0)`} fill="none" strokeWidth={face.stroke} strokeLinecap={face.cap} strokeLinejoin={face.join ?? 'miter'} strokeMiterlimit={face.stroke > 12 ? 2 : 4}>
      {parts.map((p, i) => !hide.includes(i) && <path key={i} d={p.d} transform={`translate(${p.at} 0)`} />)}
    </g>
  )
  return (
    <svg viewBox={`0 0 ${Math.round(total * 10) / 10} 56`} role="img" aria-label={name} className={className}>
      {badge ? (
        <>
          <mask id={id}><rect width={total} height="56" fill="#fff" /><g stroke="#000">{word}</g><path d={`M8 13.5H${total - 8}M8 42.5H${total - 8}`} stroke="#000" strokeWidth="1.6" /></mask>
          <rect y="7" width={total} height="42" rx="5" fill="currentColor" mask={`url(#${id})`} />
        </>
      ) : <>{mark}<g stroke="currentColor">{word}</g></>}
    </svg>
  )
}
