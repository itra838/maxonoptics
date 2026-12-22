import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Crumbs } from '@/components/store/bits'
import { CollectionLive, CollectionStatic } from '@/components/store/Collection'
import { getItems, slim } from '@/components/store/data'
import { getCommerce } from '@/lib/commerce'
import { sortItems } from '@/lib/store/facets'
import { getSampleRatings } from '@/lib/store/reviews'

const ALL = { title: 'All products', description: 'Every telescope, mount, camera and part we list, filtered by the specs that decide the fit.' }

const find = async (handle: string) => (handle === 'all' ? ALL : (await getCommerce().getCollections()).find((c) => c.handle === handle))

export async function generateStaticParams() {
  return [{ handle: 'all' }, ...(await getCommerce().getCollections()).map((c) => ({ handle: c.handle }))]
}

export async function generateMetadata({ params }: PageProps<'/collections/[handle]'>): Promise<Metadata> {
  const { handle } = await params
  const c = await find(handle)
  return c ? { title: c.title, description: c.description, alternates: { canonical: `/collections/${handle}` } } : {}
}

async function CollectionPage({ handle }: { handle: string }) {
  const [c, all, ratings] = await Promise.all([find(handle), getItems(), getSampleRatings()])
  if (!c) notFound()
  const items = sortItems(handle === 'all' ? all : all.filter((i) => i.pillar === handle), 'stock').map(slim)
  return (
    <div className="wrap">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: c.title }]} />
      <h1 className="h-page">{c.title}</h1>
      <p className="dim prose mb-6 mt-1">{c.description}</p>
      <Suspense fallback={<CollectionStatic collection={handle} items={items} ratings={ratings} />}><CollectionLive collection={handle} items={items} ratings={ratings} /></Suspense>
    </div>
  )
}

/** The shell shows at once on a click; a direct visit gets the finished page. */
export default function Page({ params }: PageProps<'/collections/[handle]'>) {
  return <Suspense fallback={<div className="min-h-dvh" />}>{params.then(({ handle }) => <CollectionPage handle={handle} />)}</Suspense>
}
