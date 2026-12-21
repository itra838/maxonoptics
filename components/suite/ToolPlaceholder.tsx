// Holding page for a suite tool that hasn't been built yet.
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import type { SuiteTool } from '@/lib/suite/tools'
import { BrandLockup } from '@/components/sky-planner/BrandLockup'

export function ToolPlaceholder({ tool }: { tool: SuiteTool }) {
  return (
    <div className="sp">
      <main className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[720px] flex-col px-4 pt-[max(40px,8vh)] pb-12">
        <div className="flex items-center justify-between gap-3">
          <BrandLockup label="Astronomy Suite" />
          <Link href="/tools" className="sp-btn sp-btn-sm sp-btn-ghost shrink-0">
            <ArrowLeft className="size-3.5" aria-hidden />
            All tools
          </Link>
        </div>
        <div className="my-auto py-16">
          <p className="text-[11px] font-medium tracking-[0.14em] text-[var(--sp-text-3)] uppercase">Coming soon</p>
          <h1 className="mt-2 text-[clamp(24px,4vw,32px)] font-semibold tracking-[-0.015em]">{tool.name}</h1>
          <p className="mt-2 max-w-[520px] text-[14.5px] leading-relaxed text-[var(--sp-text-2)]">{tool.description}</p>
        </div>
      </main>
    </div>
  )
}
