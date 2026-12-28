import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Crumbs } from '@/components/store/bits'
import { BrandLogo } from '@/components/store/BrandLogo'
import { CollectionLive, CollectionStatic } from '@/components/store/Collection'
import { Poster } from '@/components/store/Poster'
import { getItems, slim } from '@/components/store/data'
import { pageMeta } from '@/lib/seo/meta'
import { brandsOf } from '@/lib/store/brands'
import { slug as slugOf, sortItems } from '@/lib/store/facets'
import { usd } from '@/lib/store/item'
import { kindPlural } from '@/lib/store/sheet'
import { buildSetups } from '@/lib/store/setups'
import { articlesFor } from '@/lib/articles/content'
import { getSampleRatings } from '@/lib/store/reviews'

export const generateStaticParams = async () => brandsOf(await getItems()).map((b) => ({ slug: b.slug }))

export async function generateMetadata({ params }: PageProps<'/brands/[slug]'>): Promise<Metadata> {
  const { slug } = await params
  const b = brandsOf(await getItems()).find((x) => x.slug === slug)
  return b ? pageMeta({ path: `/brands/${b.slug}`, title: b.name, description: `${b.name}: ${b.tagline}.` }) : {}
}

async function BrandPage({ slug }: { slug: string }) {
  const [all, ratings] = await Promise.all([getItems(), getSampleRatings()])
  const brands = brandsOf(all)
  const brand = brands.find((b) => b.slug === slug)
  const items = sortItems(all.filter((i) => i.vendor === brand?.name), 'featured').map(slim)
  if (!brand || !items.length) notFound()
  // Kinds of product, the largest group first, with the price each starts at.
  const kinds = [...Map.groupBy(items, (i) => kindPlural(i.kind))].map(([name, l]) => ({ name, count: l.length, from: Math.min(...l.map((i) => i.price)) })).sort((a, b) => b.count - a.count).slice(0, 6)
  const used = buildSetups(all).filter((s) => s.parts.some((p) => p.item.vendor === brand.name)).slice(0, 5)
  const reads = [...new Map(items.flatMap((i) => articlesFor(i.handle)).map((a) => [a.slug, a])).values()].slice(0, 4)
  const others = brands.filter((b) => b.slug !== slug)
  return (
    <div className="wrap">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { href: '/brands', label: 'Brands' }, { label: brand.name }]} />
      <div className="night mb-7 grid items-center gap-x-10 gap-y-4 rounded-lg bg-[var(--night)] px-6 py-9 text-white sm:px-9 md:grid-cols-[auto_1fr]">
        <h1><BrandLogo slug={slug} name={brand.name} className="h-12 w-auto max-w-full" /></h1>
        <p className="text-[17px] text-[var(--night-ink)] md:border-l md:border-[var(--night-line)] md:pl-10">{brand.tagline}</p>
      </div>
      <div className="mb-9 grid gap-x-12 gap-y-7 lg:grid-cols-[1fr_1fr]">
        <div>
          <h2 className="h-sec">What {brand.name} makes</h2>
          <ul className="mt-3">{kinds.map((k) => <li key={k.name} className="flex items-baseline justify-between gap-4 border-b border-[var(--line)] py-2"><Link href={`/brands/${brand.slug}?category=${slugOf(k.name)}#all-h`} className="link font-[600]">{k.name}</Link><span className="small dim">{k.count} {k.count === 1 ? 'product' : 'products'}, from {usd(k.from)}</span></li>)}</ul>
        </div>
        {used.length > 0 && (
          <div>
            <h2 className="h-sec">Complete setups that use it</h2>
            <ul className="mt-3">{used.map((s) => <li key={s.slug} className="border-b border-[var(--line)] py-2"><Link href={`/setups/${s.slug}`} className="link font-[600]">{s.goal}</Link><span className="small dim block">{s.name}, {usd(s.total)} for everything</span></li>)}</ul>
          </div>
        )}
      </div>
      <h2 id="all-h" className="h-sec mb-4 scroll-mt-32">All {brand.name} products</h2>
      <Suspense fallback={<CollectionStatic collection="brand" items={items} ratings={ratings} />}><CollectionLive collection="brand" items={items} ratings={ratings} /></Suspense>
      {reads.length > 0 && (
        <section className="rule sec" aria-labelledby="reads-h">
          <h2 id="reads-h" className="h-sec mb-4">Worth reading first</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{reads.map((a) => <Poster key={a.slug} article={a} />)}</div>
        </section>
      )}
      {others.length > 0 && (
        <nav aria-labelledby="more-h" className="rule sec">
          <h2 id="more-h" className="h-sec">More brands</h2>
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{others.map((b) => <li key={b.slug}><Link href={`/brands/${b.slug}`} className="brand-card h-24 !grid place-items-center px-5"><BrandLogo slug={b.slug} name={b.name} className="h-auto max-h-8 w-full" /></Link></li>)}</ul>
        </nav>
      )}
    </div>
  )
}

/** The shell shows at once on a click; a direct visit gets the finished page. */
export default function Page({ params }: PageProps<'/brands/[slug]'>) {
  return <Suspense fallback={<div className="min-h-dvh" />}>{params.then(({ slug }) => <BrandPage slug={slug} />)}</Suspense>
}
