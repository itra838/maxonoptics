// The intro video's own page. Google shows a video in its results only from a page where that video is the main thing.
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { JsonLd } from '@/components/seo/JsonLd'
import { BrandLockup } from '@/components/sky-planner/BrandLockup'
import { IntroVideo } from '@/components/suite/IntroVideo'
import { breadcrumbLd } from '@/lib/seo/breadcrumb'
import { pageMeta } from '@/lib/seo/meta'
import { videoLd } from '@/lib/seo/schema'
import { INTRO_VIDEO } from '@/lib/suite/intro-video'
import { suiteTool } from '@/lib/suite/tools'
import '../sky-planner.css'

const tool = suiteTool('sky-planner')

export const metadata = pageMeta({
  path: INTRO_VIDEO.path, title: 'Sky Explorer in 43 Seconds: Intro Video', description: INTRO_VIDEO.description,
  image: { url: INTRO_VIDEO.share, alt: 'Sky Explorer showing the Pleiades inside the frame of a telescope and camera', width: 1200, height: 630 },
})

export default function IntroPage() {
  return (
    <div className="sp">
      <JsonLd data={videoLd(INTRO_VIDEO)} />
      <JsonLd data={breadcrumbLd([{ href: '/', label: 'Home' }, { href: '/tools', label: 'Free tools' }, { href: tool.href, label: tool.name }, { label: 'Intro video' }])} />
      <main className="mx-auto w-full max-w-[920px] px-4 pt-16 pb-14">
        <BrandLockup size="lg" />
        <h1 className="mt-7 mb-5 text-[clamp(24px,3.6vw,34px)] leading-[1.15] font-semibold tracking-[-0.02em] text-balance">Your whole night, planned before you set up</h1>
        <IntroVideo chapters />
        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-[var(--sp-border)] pt-6">
          <Link href={tool.href} className="sp-btn sp-btn-primary sp-btn-lg">Open Sky Explorer<ArrowRight className="size-4" aria-hidden /></Link>
          <p className="text-[13.5px] text-[var(--sp-text-2)]">Free, with no account. Works on a computer or a phone.</p>
        </div>
      </main>
    </div>
  )
}
