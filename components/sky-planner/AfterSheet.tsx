'use client'
// "Afterwards", the last planning step: look at the photos, count the hours, and score the forecast.
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { stepBefore } from '@/lib/sky-planner/plan-path'
import type { SavedTarget } from '@/lib/sky-planner/target-list'
import { useProjects } from '@/lib/sky-planner/projects'
import { FeatureSheet } from './FeatureSheet'
import { PathBar, PathFooter, usePath } from './PlanPath'
import { Projects } from './Projects'

function Tool({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <li>
      <Link href={href} className="group flex items-center justify-between gap-4 py-3">
        <span className="min-w-0">
          <span className="block text-[13.5px] font-medium">{title}</span>
          <span className="block text-[12.5px] text-pretty text-[var(--sp-text-3)]">{text}</span>
        </span>
        <ArrowRight className="size-4 shrink-0 text-[var(--sp-text-3)] group-hover:text-[var(--sp-text)]" aria-hidden />
      </Link>
    </li>
  )
}

export function AfterSheet({ targets, today, imaging, onOpen, onClose }: { targets: SavedTarget[]; today: string; imaging: boolean; onOpen: (id: string) => void; onClose: () => void }) {
  const path = usePath()
  // Counting photo hours is for people with a camera, or with hours counted before.
  const counts = useProjects().length > 0 || imaging
  const before = path && stepBefore(path.steps, 'after')
  return (
    <FeatureSheet
      title="Afterwards"
      subtitle="Learn from the night, then plan the next one"
      path={<PathBar current="after" />}
      footer={<PathFooter back={before && { label: before.label, onClick: () => path.go(before.id) }} next={{ label: 'Plan another target', onClick: () => path?.go('target') }} />}
      onClose={onClose}
    >
      {counts && (
        <>
          <h3 className="text-[14px] font-semibold">What you have so far</h3>
          <div className="mt-1.5">
            <Projects targets={targets} today={today} onOpen={onOpen} />
          </div>
        </>
      )}
      <h3 className={`${counts ? 'mt-5 border-t border-[var(--sp-border)] pt-4 ' : ''}text-[14px] font-semibold`}>Look back at the night</h3>
      <ul className="mt-1 divide-y divide-[var(--sp-border)]">
        {imaging && <Tool href="/tools/photo-check" title="Check my photo" text="Measures your stars, focus and tilt, and finds where the photo points so you can frame the same view again." />}
        <Tool href="/tools/weather-scorecard" title="Weather Scorecard" text="Was the forecast right? See how far to trust it next time." />
      </ul>
    </FeatureSheet>
  )
}
