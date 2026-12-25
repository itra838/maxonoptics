'use client'
// Shown each time a returning visitor opens Sky Explorer: confirm the saved gear before planning.
import { ArrowRight, Camera, Eye, MapPin, Pencil, Repeat } from 'lucide-react'
import type { PlannerProfile } from '@/lib/astronomy/types'
import { useSetups } from '@/lib/sky-planner/setups'
import { BrandLockup } from './BrandLockup'

export function GearCheck({ profile, onSame, onSwitch, onChange }: { profile: PlannerProfile; onSame: () => void; onSwitch: () => void; onChange: () => void }) {
  const { hardware, location } = profile
  const setups = useSetups()
  const several = setups.gear.length > 1 || setups.places.length > 1
  const GearIcon = hardware.mode === 'imaging' ? Camera : Eye
  return (
    <div className="relative z-10 flex min-h-dvh items-start justify-center px-4 pt-[max(56px,12vh)] pb-10">
      <div className="sp-fade-in w-full max-w-[460px]">
        <div className="mb-8 flex items-center justify-between">
          <BrandLockup size="lg" />
        </div>
        <section aria-labelledby="sp-gear-check-h" className="rounded-2xl border border-[var(--sp-border-strong)] bg-[color-mix(in_srgb,var(--sp-panel)_84%,transparent)] p-5 backdrop-blur-md sm:p-6">
          <h1 id="sp-gear-check-h" className="text-[20px] font-semibold tracking-[-0.01em]">
            Still using the same gear?
          </h1>
          <p className="mt-1 text-[13.5px] text-[var(--sp-text-2)]">Tonight’s targets and advice are tuned to this setup.</p>
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-[var(--sp-border)] bg-[var(--sp-panel-2)] px-3.5 py-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-[var(--sp-border)] text-[var(--sp-text-2)]">
              <GearIcon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-medium">{hardware.label}</span>
              <span className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] text-[var(--sp-text-3)]">
                <MapPin className="size-3 shrink-0" aria-hidden />
                {location.label}
              </span>
            </span>
          </div>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="sp-btn" onClick={onChange}>
              <Pencil className="size-3.5" aria-hidden />
              Change gear
            </button>
            {several && (
              <button type="button" className="sp-btn" onClick={onSwitch}>
                <Repeat className="size-3.5" aria-hidden />
                Switch
              </button>
            )}
            <button type="button" className="sp-btn sp-btn-primary" onClick={onSame} autoFocus>
              Yes, same gear
              <ArrowRight className="size-4" aria-hidden />
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
