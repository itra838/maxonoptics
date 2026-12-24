'use client'
import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Info, Loader2, ShoppingBag } from 'lucide-react'
import type { GearRuleHit } from '@/lib/astronomy/gear-rules'
import { addGearToCart, resolveRecommendations, type GearRecommendation } from '@/lib/sky-planner/gear-bridge'

type AddState = Record<string, 'adding' | 'added' | 'error'>

export function GearPanel({ hits }: { hits: GearRuleHit[] }) {
  const key = hits.map((h) => `${h.id}:${h.title}:${h.tags.join(',')}`).join('|')
  const [state, setState] = useState<{ key: string; recs: GearRecommendation[] } | null>(null)
  const [adds, setAdds] = useState<AddState>({})

  useEffect(() => {
    let live = true
    resolveRecommendations(hits)
      .then((recs) => live && setState({ key, recs }))
      .catch(() => live && setState({ key, recs: hits.map((h) => ({ ...h, products: [] })) }))
    return () => {
      live = false
    }
    // `key` captures every input that matters; `hits` is rebuilt each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const recs = state?.recs ?? hits.map((h) => ({ ...h, products: [] }))
  const loading = state?.key !== key

  const add = async (merchandiseId: string, ruleId: string) => {
    setAdds((a) => ({ ...a, [merchandiseId]: 'adding' }))
    try {
      await addGearToCart(merchandiseId, ruleId)
      setAdds((a) => ({ ...a, [merchandiseId]: 'added' }))
    } catch {
      setAdds((a) => ({ ...a, [merchandiseId]: 'error' }))
    }
  }

  return (
    <section aria-labelledby="sp-gear-h" data-tour="gear" className="sp-panel p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="sp-gear-h" className="text-[14px] font-semibold">
          Gear for tonight’s conditions
        </h2>
        <span className="hidden text-[12px] text-[var(--sp-text-3)] sm:inline">From the MaxonOptics catalog</span>
      </div>
      {!recs.length ? (
        <p className="mt-2 text-[13px] text-[var(--sp-text-2)]">Nothing to add: your setup suits tonight’s sky and target.</p>
      ) : (
        <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
          {recs.map((r) => (
            <li key={r.id} className="flex min-w-0 flex-col rounded-xl border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3.5">
              <div className="flex items-start gap-2">
                {r.severity === 'warn' ? (
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--sp-warn)]" aria-hidden />
                ) : (
                  <Info className="mt-0.5 size-4 shrink-0 text-[var(--sp-accent-hi)]" aria-hidden />
                )}
                <div>
                  <h3 className="text-[13px] font-semibold">{r.title}</h3>
                  <p className="mt-1 text-[13px] text-[var(--sp-text-2)]">{r.advice}</p>
                </div>
              </div>
              {loading && r.tags.length > 0 && <div className="sp-skeleton mt-3 h-12" />}
              {!loading && r.products.length > 0 && (
                <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
                  {r.products.map((p) => {
                    const s = p.merchandiseId ? adds[p.merchandiseId] : undefined
                    return (
                      <li key={p.handle} className="flex items-center gap-3 rounded-lg border border-[var(--sp-border)] bg-[var(--sp-panel)] px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-medium sm:truncate">{p.title}</div>
                          <div className="sp-num flex flex-wrap items-center gap-x-2 text-[12px]">
                            <span>{p.price}</span>
                            {p.compareAt && <s className="text-[var(--sp-text-3)]">{p.compareAt}</s>}
                            <span className="text-[var(--sp-text-3)]">{p.availability}</span>
                          </div>
                        </div>
                        {p.merchandiseId ? (
                          <button
                            type="button"
                            className={`sp-btn sp-btn-sm shrink-0 ${s === 'added' ? '' : 'sp-btn-primary'}`}
                            disabled={s === 'adding' || s === 'added'}
                            onClick={() => add(p.merchandiseId!, r.id)}
                            aria-label={`Add ${p.title} to cart`}
                          >
                            {s === 'adding' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : s === 'added' ? <Check className="size-3.5" aria-hidden /> : <ShoppingBag className="size-3.5" aria-hidden />}
                            {s === 'added' ? 'In cart' : s === 'error' ? 'Retry' : 'Add'}
                          </button>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
