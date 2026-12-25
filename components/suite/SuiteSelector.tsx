// Maxon Astronomy Suite home: the flagship Sky Explorer up front, the other tools beneath it,
// all over the same star-formation backdrop as the Sky Explorer setup.
import Link from 'next/link'
import { ArrowRight, Aperture, BatteryMedium, CloudSun, Ruler, Telescope, type LucideIcon } from 'lucide-react'
import { SUITE_TOOLS } from '@/lib/suite/tools'
import { BrandLockup } from '@/components/sky-planner/BrandLockup'
import { FormationBackdrop } from '@/components/sky-planner/FormationBackdrop'

const ICONS: Record<string, LucideIcon> = {
  'sky-planner': Telescope,
  backfocus: Ruler,
  'power-check': BatteryMedium,
  'weather-scorecard': CloudSun,
  'photo-check': Aperture,
}

export function SuiteSelector() {
  const [flagship, ...rest] = SUITE_TOOLS
  const FlagIcon = ICONS[flagship.slug]
  return (
    <div className="sp">
      <FormationBackdrop />
      <main className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[920px] flex-col px-4 pt-[max(48px,9vh)] pb-12">
        <BrandLockup size="lg" label="Astronomy Suite" href="/" />
        <h1 className="mt-8 max-w-[560px] text-[clamp(26px,4.4vw,38px)] leading-[1.12] font-semibold tracking-[-0.02em] text-balance">
          Tools for clearer, better-planned nights under the stars.
        </h1>
        <p className="mt-3 max-w-[520px] text-[14.5px] leading-relaxed text-[var(--sp-text-2)]">Pick a tool to start. Plan the night, check the gear, and see afterwards how the forecast and your photos did.</p>

        <Link
          href={flagship.href}
          className="sp-suite-card group relative mt-8 grid overflow-hidden rounded-2xl border border-[var(--sp-border-strong)] bg-[color-mix(in_srgb,var(--sp-panel)_82%,transparent)] p-5 backdrop-blur-md sm:grid-cols-[1fr_auto] sm:items-end sm:p-7"
        >
          <span aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-[radial-gradient(circle,rgb(37_99_235_/_0.28),transparent_65%)]" />
          <span className="relative">
            <span className="flex items-center gap-2 text-[11px] font-medium tracking-[0.14em] text-[var(--sp-accent-hi)] uppercase">
              <FlagIcon className="size-3.5" aria-hidden />
              Flagship · 01
            </span>
            <span className="mt-3 block text-[24px] font-semibold tracking-[-0.015em] sm:text-[28px]">{flagship.name}</span>
            <span className="mt-1 block text-[15px] text-[var(--sp-text)]">{flagship.tagline}</span>
            <span className="mt-2 block max-w-[520px] text-[13.5px] leading-relaxed text-[var(--sp-text-2)]">{flagship.description}</span>
          </span>
          <span className="sp-btn sp-btn-primary relative mt-5 self-start sm:mt-0 sm:self-end">
            Open Sky Explorer
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
          </span>
        </Link>

        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {rest.map((t, i) => {
            const Icon = ICONS[t.slug]
            return (
              <li key={t.slug}>
                <Link
                  href={t.href}
                  className="sp-suite-card group flex h-full flex-col rounded-xl border border-[var(--sp-border)] bg-[color-mix(in_srgb,var(--sp-panel)_76%,transparent)] p-4 backdrop-blur-md"
                >
                  <span className="flex items-center justify-between">
                    <span className="grid size-8 place-items-center rounded-lg border border-[var(--sp-border)] text-[var(--sp-text-2)]">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="sp-num text-[11px] text-[var(--sp-text-3)]">{String(i + 2).padStart(2, '0')}</span>
                  </span>
                  <span className="mt-3 text-[15px] font-semibold">{t.name}</span>
                  <span className="mt-1 text-[13px] leading-relaxed text-[var(--sp-text-2)]">{t.tagline}</span>
                  <span className="mt-auto pt-4 text-[11px] font-medium tracking-[0.1em] text-[var(--sp-text-3)] uppercase">{t.status === 'live' ? 'Ready' : 'Coming soon'}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </main>
    </div>
  )
}
