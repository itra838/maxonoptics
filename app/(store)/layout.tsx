import { Archivo } from 'next/font/google'
import Image from 'next/image'
import Link from 'next/link'
import type { Metadata } from 'next'
import { CartDrawer } from '@/components/store/Cart'
import { getMenu } from '@/components/store/data'
import { Header } from '@/components/store/Header'
import { VisitNotice } from '@/components/visits/Notice'
import { getArticle } from '@/lib/articles/content'
import { CONTACT_EMAIL, CONTACT_PHONE, FEATURED_ARTICLES, PILLARS, TOOLS } from '@/lib/store/site'
import { countsVisits, isConceptStore } from '@/lib/commerce'
import './store.css'

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-store', display: 'swap' })

/** A safety net: every page sets its own robots rule through pageMeta(). */
export const metadata: Metadata = {
  ...(isConceptStore() && { robots: { index: false } }),
}

const FOOT = [
  { title: 'Shop', links: [...PILLARS.map((p) => [`/collections/${p.handle}`, p.title]), ['/sale', 'Sale'], ['/brands', 'Shop by brand']] },
  { title: 'Build a rig', links: [['/choose', 'Help me choose'], ['/rig', 'My rig'], ['/setups', 'Complete setups'], ['/setup-check', 'Ask for a setup check'], ['/compare', 'Compare products']] },
  { title: 'Learn', links: [['/articles', 'Articles'], ...TOOLS.map((t) => [t.href, t.title])] },
  { title: 'Help', links: [['/help#shipping', 'Shipping'], ['/help#returns', 'Returns'], ['/help#warranty', 'Warranty'], ['/help#fit', 'How fit checks work'], ['/schools-and-clubs', 'Schools, clubs and businesses'], ['/help#about', 'About and contact'], ['/help#privacy', 'Privacy'], ['/help/photos', 'Photo credits']] },
]

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const menu = await getMenu()
  const reads = FEATURED_ARTICLES.map(getArticle).filter((a) => a !== undefined).map(({ slug, title, stop, number, numberLabel }) => ({ slug, title, stop, number, numberLabel }))
  return (
    <div className={`store ${archivo.variable}`}>
      <a href="#main" className="skip">Skip to content</a>
      {isConceptStore() && <aside aria-label="About this store" className="bg-[var(--act-deep)] px-4 py-1.5 text-center text-[13px] font-[550] text-white">This is a concept store. The products and reviews are samples, and nothing is for sale. <Link href="/help#about" className="underline underline-offset-2">About this store</Link></aside>}
      <Header pillars={menu} reads={reads} />
      <main id="main" tabIndex={-1} className="flex-1 !outline-none">{children}</main>
      <footer className="foot night bg-[var(--night)] text-[var(--night-ink)]">
        <div className="wrap grid grid-cols-2 gap-x-6 gap-y-9 py-12 lg:grid-cols-[1.5fr_repeat(4,1fr)]">
          <div className="col-span-2 lg:col-span-1">
            <Image src="/brand/maxon-wordmark-white.png" alt="MaxonOptics" width={1409} height={216} className="h-5 w-auto" />
            <p className="mt-4 max-w-[34ch]">Telescopes and imaging gear for the US, with the fit worked out before you pay.</p>
            <p className="mt-3"><a className="inline-flex min-h-6 items-center underline underline-offset-4" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a><br />{CONTACT_PHONE}</p>
          </div>
          {FOOT.map((f) => (
            <nav key={f.title} aria-label={f.title}>
              <p className="mb-2 font-[650] text-white">{f.title}</p>
              <ul>{f.links.map(([h, l]) => <li key={h}><Link href={h} className="tlink inline-flex min-h-8 items-center">{l}</Link></li>)}</ul>
            </nav>
          ))}
        </div>
        <div className="wrap border-t border-[var(--night-line)] py-5 small">Never look at the Sun through any telescope without a certified solar filter made for it.</div>
      </footer>
      <CartDrawer />
      {countsVisits() && <VisitNotice />}
    </div>
  )
}
