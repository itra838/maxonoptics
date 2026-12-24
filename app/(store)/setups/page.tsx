import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, PackageCheck, RotateCcw, Truck } from 'lucide-react'
import { Crumbs } from '@/components/store/bits'
import { getItems } from '@/components/store/data'
import { Drawing } from '@/components/store/Drawing'
import { Photo } from '@/components/store/Photo'
import { pageMeta } from '@/lib/seo/meta'
import { usd } from '@/lib/store/item'
import { RIG_RETURN_DAYS } from '@/lib/store/shipping'
import { photo, SETUP_PHOTO } from '@/lib/store/photos'
import { buildSetups } from '@/lib/store/setups'

export async function generateMetadata(): Promise<Metadata> {
  return pageMeta({ path: '/setups', title: 'Complete setups', description: 'Telescope, mount, camera and the parts between them, checked against each other and sold as one list.', listed: buildSetups(await getItems()).length > 0 })
}

export default async function SetupsPage() {
  const setups = buildSetups(await getItems()).sort((a, b) => a.total - b.total)
  return (
    <div className="wrap pb-16">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Complete setups' }]} />
      <h1 className="h-page">Complete setups</h1>
      <p className="dim prose mb-6 mt-1">Pick what you want to do, and get everything you need to do it in one go. We&apos;ve checked that every part works with the others.</p>
      <ul className="mb-7 flex flex-wrap gap-x-8 gap-y-2">{([[PackageCheck, 'Every part checked to fit'], [Truck, 'The whole setup ships free'], [RotateCcw, `${RIG_RETURN_DAYS} days to return it`]] as const).map(([Icon, t]) => <li key={t} className="flex items-center gap-2 font-[600]"><Icon className="size-5 text-[var(--act)]" strokeWidth={1.75} aria-hidden />{t}</li>)}</ul>
      <ul className="grid gap-x-7 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
        {setups.map((s, k) => {
          const lead = s.parts[0].item
          const cam = s.parts.find((p) => p.item.kind === 'camera')?.item
          return (
            <li key={s.slug} className="setup-card">
              <div className="plate aspect-[4/3] rounded-lg">{SETUP_PHOTO[s.slug] ? <Photo photo={photo(SETUP_PHOTO[s.slug])} eager={k < 3} decorative sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" /> : <Drawing item={lead} camera={cam} />}</div>
              <h2 className="mt-4 text-[1.2rem]"><Link href={`/setups/${s.slug}`}>{s.goal}</Link></h2>
              <p className="dim mt-2">{s.story}</p>
              <p className="mt-auto flex items-baseline gap-3 pt-4"><b className="text-[22px] font-[700] leading-none">{usd(s.total)}</b><span className="small dim">for all {s.parts.length} parts</span><span className="ml-auto inline-flex items-center gap-1.5 self-center font-[600] text-[var(--act)]" aria-hidden>See it<ArrowRight className="size-4" strokeWidth={2} /></span></p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
