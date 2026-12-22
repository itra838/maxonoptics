import type { Metadata } from 'next'
import Link from 'next/link'
import { Crumbs, FitLabel } from '@/components/store/bits'
import { getItems } from '@/components/store/data'
import { Drawing } from '@/components/store/Drawing'
import { Photo } from '@/components/store/Photo'
import { usd } from '@/lib/store/item'
import { RIG_RETURN_DAYS } from '@/lib/store/shipping'
import { photo, SETUP_PHOTO } from '@/lib/store/photos'
import { buildSetups } from '@/lib/store/setups'

export const metadata: Metadata = { title: 'Complete setups', description: 'Telescope, mount, camera and the parts between them, checked against each other and sold as one list.', alternates: { canonical: '/setups' } }

export default async function SetupsPage() {
  const setups = buildSetups(await getItems())
  return (
    <div className="wrap pb-16">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Complete setups' }]} />
      <h1 className="h-page">Complete setups</h1>
      <p className="dim prose mb-6 mt-1">Pick by what you want to do. Each list is checked for load, thread, spacing, sensor coverage and power, and you can drop anything you already own. Every full list ships free, with {RIG_RETURN_DAYS} days to return it.</p>
      <ul>
        {setups.map((s, k) => {
          const lead = s.parts[0].item
          const cam = s.parts.find((p) => p.item.kind === 'camera')?.item
          return (
            <li key={s.slug} className="grid gap-x-8 gap-y-4 border-t border-[var(--line-2)] py-7 md:grid-cols-[300px_1fr] lg:grid-cols-[340px_1fr_300px]">
              <Link href={`/setups/${s.slug}`} tabIndex={-1} aria-hidden className="plate aspect-[4/3] rounded-lg">{SETUP_PHOTO[s.slug] ? <Photo photo={photo(SETUP_PHOTO[s.slug])} eager={k === 0} decorative sizes="(min-width: 768px) 340px, 100vw" /> : <Drawing item={lead} camera={cam} />}</Link>
              <div>
                <h2 className="h-sec"><Link href={`/setups/${s.slug}`} className="tlink">{s.goal}</Link></h2>
                <p className="prose mt-2">{s.story}</p>
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">{s.facts.map((f) => <li key={f.label}><FitLabel fit={f.fit}>{f.label}: {f.value}</FitLabel></li>)}</ul>
              </div>
              <div className="md:col-start-2 lg:col-start-auto">
                <p className="text-[24px] font-[700] leading-none">{usd(s.total)}</p>
                <p className="small dim mt-1.5">{s.parts.length} parts, priced one by one</p>
                <Link href={`/setups/${s.slug}`} className="btn btn-act mt-4">See the parts</Link>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
