import type { Spacing } from '@/lib/store/fit'
import { n } from '@/lib/store/item'

const TONES = ['#1b2f66', '#2f57b3', '#1f4fd8', '#4a6fb8', '#16264f']

/** The path from the corrector's shoulder to the sensor, drawn to length. */
export function SpacingTrain({ spacing: s }: { spacing: Spacing }) {
  if (s.target === null || s.gap === null) return null
  const want = s.target + s.glass
  const full = Math.max(want, s.total)
  const ok = Math.abs(s.gap) <= 1
  return (
    <div>
      <div className="flex h-14 w-full overflow-hidden rounded" role="img" aria-label={`${s.parts.map((p) => `${p.title} ${n(p.mm, 2)} mm`).join(', ')}. Total ${n(s.total, 2)} of ${n(want, 2)} mm.`}>
        {s.parts.map((p, k) => <span key={p.title} className="mono grid min-w-0 place-items-center border-r border-white text-[13px] font-[600] text-white" style={{ width: `${(p.mm / full) * 100}%`, background: TONES[k % TONES.length] }}>{n(p.mm, 1)}</span>)}
        {s.gap > 0.05 && <span className="mono grid min-w-0 place-items-center bg-[var(--warn-bg)] text-[12px] font-[600] text-[var(--warn)]" style={{ width: `${(s.gap / full) * 100}%` }}>{s.gap > 3 ? n(s.gap, 1) : ''}</span>}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 small">{s.parts.map((p, k) => <li key={p.title} className="flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: TONES[k % TONES.length] }} aria-hidden />{p.title}, {n(p.mm, 2)} mm</li>)}</ul>
      <p className={`mt-2 font-[600] ${ok ? 'text-[var(--ok)]' : 'text-[var(--warn)]'}`}>{n(s.total, 2)} mm of parts for {n(want, 2)} mm{s.glass > 0 && ` (${n(s.target, 2)} mm plus ${n(s.glass, 2)} mm for the filter glass)`}. {Math.abs(s.gap) < 0.06 ? 'On target.' : s.gap > 0 ? `${n(s.gap, 2)} mm left to ${ok ? 'shim' : 'fill'}.` : `${n(-s.gap, 2)} mm too long.`}</p>
    </div>
  )
}
