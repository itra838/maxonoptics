import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Crumbs } from '@/components/store/bits'
import { CollectionLive, CollectionStatic } from '@/components/store/Collection'
import { getItems, slim } from '@/components/store/data'
import { Photo } from '@/components/store/Photo'
import { SeenCollection } from '@/components/visits/Seen'
import { countsVisits } from '@/lib/commerce'
import { pageMeta } from '@/lib/seo/meta'
import { INTRO } from '@/lib/store/browse'
import { getMainCollections } from '@/lib/store/collections'
import { sortItems } from '@/lib/store/facets'
import { photo, PILLAR_PHOTO } from '@/lib/store/photos'
import { getSampleRatings } from '@/lib/store/reviews'

const ALL = { id: '', title: 'All products', description: 'Everything we sell, from first telescopes to observatory mounts.' }

const find = async (handle: string) => (handle === 'all' ? ALL : (await getMainCollections()).find((c) => c.handle === handle))

export async function generateStaticParams() {
  return [{ handle: 'all' }, ...(await getMainCollections()).map((c) => ({ handle: c.handle }))]
}

export async function generateMetadata({ params }: PageProps<'/collections/[handle]'>): Promise<Metadata> {
  const { handle } = await params
  const c = await find(handle)
  return c ? pageMeta({ path: `/collections/${handle}`, title: c.title, description: c.description }) : {}
}

async function CollectionPage({ handle }: { handle: string }) {
  const [c, all, ratings] = await Promise.all([find(handle), getItems(), getSampleRatings()])
  if (!c) notFound()
  const items = sortItems(handle === 'all' ? all : all.filter((i) => i.pillar === handle), 'featured').map(slim)
  return (
    <div className="wrap">
      {countsVisits() && c.id && <SeenCollection id={c.id} handle={handle} />}
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: c.title }]} />
      <div className="night mb-6 grid overflow-hidden rounded-lg bg-[var(--night)] text-white sm:grid-cols-[1fr_minmax(0,42%)]">
        <div className="self-center p-5 sm:p-7"><h1 className="h-page">{c.title}</h1><p className="prose mt-1.5 text-[var(--night-ink)]">{INTRO[handle] ?? c.description}</p></div>
        <div className="h-[130px] sm:h-[190px]"><Photo photo={photo(PILLAR_PHOTO[handle] ?? 'hero')} eager decorative className={handle === 'telescopes' ? 'object-top' : ''} sizes="(min-width: 640px) 42vw, 100vw" /></div>
      </div>
      <Suspense fallback={<CollectionStatic collection={handle} items={items} ratings={ratings} />}><CollectionLive collection={handle} items={items} ratings={ratings} /></Suspense>
    </div>
  )
}

/** The shell shows at once on a click; a direct visit gets the finished page. */
export default function Page({ params }: PageProps<'/collections/[handle]'>) {
  return <Suspense fallback={<div className="min-h-dvh" />}>{params.then(({ handle }) => <CollectionPage handle={handle} />)}</Suspense>
}
