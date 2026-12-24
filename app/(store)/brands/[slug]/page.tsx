import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Crumbs } from '@/components/store/bits'
import { BrandLogo } from '@/components/store/BrandLogo'
import { CollectionLive, CollectionStatic } from '@/components/store/Collection'
import { getItems, slim } from '@/components/store/data'
import { pageMeta } from '@/lib/seo/meta'
import { BRANDS, brandBySlug } from '@/lib/store/brands'
import { sortItems } from '@/lib/store/facets'
import { getSampleRatings } from '@/lib/store/reviews'

export const generateStaticParams = () => BRANDS.map((b) => ({ slug: b.slug }))

export async function generateMetadata({ params }: PageProps<'/brands/[slug]'>): Promise<Metadata> {
  const b = brandBySlug((await params).slug)
  return b && (await getItems()).some((i) => i.vendor === b.name) ? pageMeta({ path: `/brands/${b.slug}`, title: b.name, description: `${b.name}: ${b.tagline}.` }) : {}
}

async function BrandPage({ slug }: { slug: string }) {
  const [all, ratings] = await Promise.all([getItems(), getSampleRatings()])
  const brand = brandBySlug(slug)
  const items = sortItems(all.filter((i) => i.vendor === brand?.name), 'featured').map(slim)
  if (!brand || !items.length) notFound()
  const others = BRANDS.filter((b) => b.slug !== slug && all.some((i) => i.vendor === b.name))
  return (
    <div className="wrap">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { href: '/brands', label: 'Brands' }, { label: brand.name }]} />
      <div className="night mb-7 grid items-center gap-x-10 gap-y-4 rounded-lg bg-[var(--night)] px-6 py-9 text-white sm:px-9 md:grid-cols-[auto_1fr]">
        <h1><BrandLogo slug={slug} className="h-12 w-auto max-w-full" /></h1>
        <p className="text-[17px] text-[var(--night-ink)] md:border-l md:border-[var(--night-line)] md:pl-10">{brand.tagline}</p>
      </div>
      <Suspense fallback={<CollectionStatic collection="brand" items={items} ratings={ratings} />}><CollectionLive collection="brand" items={items} ratings={ratings} /></Suspense>
      {others.length > 0 && (
        <nav aria-labelledby="more-h" className="rule sec">
          <h2 id="more-h" className="h-sec">More brands</h2>
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{others.map((b) => <li key={b.slug}><Link href={`/brands/${b.slug}`} className="brand-card h-24 !grid place-items-center px-5"><BrandLogo slug={b.slug} className="h-auto max-h-8 w-full" /></Link></li>)}</ul>
        </nav>
      )}
    </div>
  )
}

/** The shell shows at once on a click; a direct visit gets the finished page. */
export default function Page({ params }: PageProps<'/brands/[slug]'>) {
  return <Suspense fallback={<div className="min-h-dvh" />}>{params.then(({ slug }) => <BrandPage slug={slug} />)}</Suspense>
}
