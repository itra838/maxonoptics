'use client'
// Shown when a visitor presses "Plan tonight with this" in the store: their own gear is replaced only if they agree.
import { ArrowRight, Telescope } from 'lucide-react'
import type { Hardware } from '@/lib/astronomy/types'
import { BrandLockup } from './BrandLockup'

export function StoreGear({ hardware, now, onUse, onKeep }: { hardware: Hardware; now: Hardware; onUse: () => void; onKeep: () => void }) {
  return (
    <div className="relative z-10 flex min-h-dvh items-start justify-center px-4 pt-[max(56px,12vh)] pb-10">
      <div className="sp-fade-in w-full max-w-[460px]">
        <div className="mb-8"><BrandLockup size="lg" /></div>
        <section aria-labelledby="sp-store-gear-h" className="rounded-2xl border border-[var(--sp-border-strong)] bg-[color-mix(in_srgb,var(--sp-panel)_84%,transparent)] p-5 backdrop-blur-md sm:p-6">
          <h1 id="sp-store-gear-h" className="text-[20px] font-semibold tracking-[-0.01em]">Plan with this gear?</h1>
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] px-3.5 py-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-[var(--sp-border)] text-[var(--sp-text-2)]"><Telescope className="size-4" aria-hidden /></span>
            <span className="min-w-0 text-[14px] font-medium [overflow-wrap:anywhere]">{hardware.label}</span>
          </div>
          <p className="mt-3 text-[13.5px] text-pretty text-[var(--sp-text-2)]">Your current gear, {now.mode === 'naked-eye' ? 'naked eye' : now.label}, stays in My gear and places. You can switch back with one press.</p>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="sp-btn" onClick={onKeep}>Keep my own gear</button>
            <button type="button" className="sp-btn sp-btn-primary" onClick={onUse} autoFocus>Use it<ArrowRight className="size-4" aria-hidden /></button>
          </div>
        </section>
      </div>
    </div>
  )
}
