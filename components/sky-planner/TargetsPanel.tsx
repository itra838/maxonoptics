'use client'
import { useState } from 'react'
import { TYPE_LABEL } from '@/lib/astronomy/catalog'
import type { ScoredTarget } from '@/lib/astronomy/scoring'
import { formatTime } from '@/lib/astronomy/time'
import type { TargetType } from '@/lib/astronomy/types'

const FILTERS: { id: string; label: string; types: TargetType[] | null }[] = [
  { id: 'all', label: 'All', types: null },
  { id: 'neb', label: 'Nebulae', types: ['emission', 'planetary', 'reflection', 'snr'] },
  { id: 'gal', label: 'Galaxies', types: ['galaxy'] },
  { id: 'clu', label: 'Clusters', types: ['open-cluster', 'globular', 'star-cloud', 'double-star'] },
  { id: 'sol', label: 'Planets', types: ['planet', 'moon'] },
]

export function TargetsPanel({ targets, selectedId, tz, onSelect }: { targets: ScoredTarget[]; selectedId: string | null; tz: string; onSelect: (t: ScoredTarget) => void }) {
  const [filter, setFilter] = useState('all')
  const f = FILTERS.find((x) => x.id === filter)!
  const list = targets.filter((t) => !f.types || f.types.includes(t.type)).slice(0, 30)
  return (
    <section aria-labelledby="sp-targets-h" className="sp-panel flex min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sp-border)] px-4 py-3">
        <h2 id="sp-targets-h" className="text-[14px] font-semibold">
          Tonight’s best targets
        </h2>
        <div className="sp-seg" role="radiogroup" aria-label="Filter targets">
          {FILTERS.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={filter === x.id} onClick={() => setFilter(x.id)} className="!h-6 !px-2 !text-[12px]">
              {x.label}
            </button>
          ))}
        </div>
      </div>
      <ol className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {list.map((t, i) => {
          const sel = t.id === selectedId
          const up = t.altNow > 0
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onSelect(t)}
                aria-current={sel ? 'true' : undefined}
                className="grid w-full grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg border px-2.5 py-2 text-left transition-colors duration-150"
                style={{ borderColor: sel ? 'var(--sp-accent)' : 'transparent', background: sel ? 'var(--sp-accent-soft)' : undefined }}
              >
                <span className="sp-num text-[12px] text-[var(--sp-text-3)]">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-medium">
                    {t.name}
                    {t.name !== t.id && t.type !== 'planet' && t.type !== 'moon' && <span className="ml-1.5 text-[12px] font-normal text-[var(--sp-text-3)]">{t.id}</span>}
                  </span>
                  <span className="block truncate text-[12px] text-[var(--sp-text-2)]">
                    {TYPE_LABEL[t.type]}
                    {t.constellation ? ` · ${t.constellation}` : ''} ·{' '}
                    <span className="sp-num">{up ? `${Math.round(t.altNow)}° up` : 'below horizon'}</span>
                    {t.maxAlt > 0 && <span className="sp-num"> · best {formatTime(t.bestTime, tz)}</span>}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="sp-num text-[14px] font-semibold" style={{ color: t.score >= 70 ? 'var(--sp-text)' : 'var(--sp-text-2)' }}>
                    {t.score}
                  </span>
                  <span className="block h-[3px] w-10 overflow-hidden rounded-full bg-[var(--sp-border-strong)]" aria-hidden>
                    <span className="block h-full rounded-full bg-[var(--sp-accent-hi)]" style={{ width: `${t.score}%` }} />
                  </span>
                </span>
              </button>
            </li>
          )
        })}
        {!list.length && <li className="px-3 py-6 text-center text-[13px] text-[var(--sp-text-3)]">Nothing in this group is up tonight. Try another filter.</li>}
      </ol>
    </section>
  )
}
