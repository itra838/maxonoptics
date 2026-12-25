'use client'
// "What you see": switch off the parts you don't need. Everything can come back here at any time.
import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { FEATURES, setHiddenFeatures, SIMPLE, useHiddenFeatures, type FeatureGroup } from '@/lib/sky-planner/features'

export function FeatureMenu({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  const hidden = useHiddenFeatures()
  const off = FEATURES.filter((f) => hidden.has(f.id)).length
  const extras = FEATURES.filter((f) => !SIMPLE.has(f.id)).map((f) => f.id)
  const simple = off === extras.length && extras.every((id) => hidden.has(id))
  const set = (ids: string[], show: boolean) => {
    const next = new Set(hidden)
    for (const id of ids) if (show) next.delete(id)
      else next.add(id)
    setHiddenFeatures(next)
  }
  const groups = [...new Set(FEATURES.map((f) => f.group))] as FeatureGroup[]
  return (
    <dialog
      ref={ref}
      aria-labelledby="sp-features-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="sp-sheet m-auto w-[min(760px,calc(100vw-24px))] rounded-2xl border border-[var(--sp-border-strong)] bg-[var(--sp-panel)] p-0 text-[var(--sp-text)] shadow-[0_30px_80px_-20px_rgb(0_0_0_/_0.9)]"
    >
      <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[var(--sp-border)] bg-[var(--sp-panel)] px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id="sp-features-title" className="text-[18px] font-semibold tracking-[-0.01em]">What you see</h2>
          <p className="text-[12.5px] text-[var(--sp-text-3)]" role="status">{off ? `${off} of ${FEATURES.length} parts hidden` : 'Everything is showing'} · remembered on this device</p>
        </div>
        <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="sp-btn sp-btn-icon shrink-0"><X className="size-4" aria-hidden /></button>
      </header>
      <div className="p-4 sm:p-5">
        <p className="max-w-[66ch] text-[13.5px] text-pretty text-[var(--sp-text-2)]">Hide what you don’t use and Sky Explorer gets simpler. Nothing you saved is lost, and you can bring any part back here.</p>
        <div className="sp-seg mt-3" role="radiogroup" aria-label="Quick choice">
          <button type="button" role="radio" aria-checked={off === 0} onClick={() => set(FEATURES.map((f) => f.id), true)}>Everything</button>
          <button type="button" role="radio" aria-checked={simple} onClick={() => setHiddenFeatures([...[...hidden].filter((id) => !FEATURES.some((f) => f.id === id)), ...extras])}>Just the basics</button>
        </div>
        <div className="mt-4 gap-x-8 sm:columns-2">
          {groups.map((g) => {
            const own = FEATURES.filter((f) => f.group === g)
            const all = own.every((f) => !hidden.has(f.id))
            return (
              <fieldset key={g} className="mb-5 break-inside-avoid">
                <legend className="sr-only">{g}</legend>
                <div className="flex items-center justify-between gap-3 border-b border-[var(--sp-border)] pb-1.5">
                  <span className="text-[14px] font-semibold" aria-hidden>{g}</span>
                  {own.length > 1 && (
                    <button type="button" className="py-1 text-[12px] text-[var(--sp-accent-hi)] underline-offset-2 hover:underline pointer-coarse:py-2.5" onClick={() => set(own.map((f) => f.id), !all)}>
                      {all ? 'Hide all' : 'Show all'}<span className="sr-only"> of {g}</span>
                    </button>
                  )}
                </div>
                {own.map((f) => (
                  <label key={f.id} className="-mx-2 flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-[var(--sp-panel-2)]">
                    <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--sp-accent)]" checked={!hidden.has(f.id)} onChange={(e) => set([f.id], e.target.checked)} />
                    <span className="min-w-0">
                      <span className="block text-[13.5px]">{f.label}</span>
                      <span className="block text-[12px] text-pretty text-[var(--sp-text-3)]">{f.hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )
          })}
        </div>
      </div>
    </dialog>
  )
}
