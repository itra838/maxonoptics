import type { Metadata } from 'next'
import Link from 'next/link'
import { Crumbs } from '@/components/store/bits'
import { BrandLogo } from '@/components/store/BrandLogo'
import { getItems } from '@/components/store/data'
import { pageMeta } from '@/lib/seo/meta'
import { BRANDS } from '@/lib/store/brands'

export async function generateMetadata(): Promise<Metadata> {
  const all = await getItems()
  return pageMeta({ path: '/brands', title: 'Shop by brand', description: 'Every brand in the store and what each one is known for.', listed: BRANDS.some((b) => all.some((i) => i.vendor === b.name)) })
}

export default async function BrandsPage() {
  const all = await getItems()
  const brands = BRANDS.map((b) => ({ ...b, count: all.filter((i) => i.vendor === b.name).length })).filter((b) => b.count > 0)
  return (
    <div className="wrap pb-16">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Brands' }]} />
      <h1 className="h-page">Shop by brand</h1>
      <p className="dim prose mb-6 mt-1">Each brand here sticks to what it does well.</p>
      {brands.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brands.map((b) => (
            <li key={b.slug}>
              <Link href={`/brands/${b.slug}`} className="brand-card">
                <span className="grid h-32 place-items-center px-8"><BrandLogo slug={b.slug} className="h-auto max-h-11 w-full max-w-[220px]" /></span>
                <span className="block border-t border-[var(--line)] px-5 py-4"><span className="block font-[600]">{b.tagline}</span><span className="small dim">{b.count} products</span></span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="border-t border-[var(--line)] py-8"><Link href="/collections/all" className="link">See every product</Link></p>}
    </div>
  )
}
