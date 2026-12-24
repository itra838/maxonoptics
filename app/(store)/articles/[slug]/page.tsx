import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ArrowRight } from 'lucide-react'
import { LightPath } from '@/components/articles/LightPath'
import { renderArticle } from '@/components/articles/mdx'
import { Toc } from '@/components/articles/Toc'
import { Crumbs } from '@/components/store/bits'
import { getItems } from '@/components/store/data'
import { Drawing } from '@/components/store/Drawing'
import { getArticle, getArticles } from '@/lib/articles/content'
import { STOPS } from '@/lib/articles/stops'
import { isConceptStore } from '@/lib/commerce'
import '../articles.css'

export async function generateStaticParams() {
  return getArticles().map((a) => ({ slug: a.slug }))
}

export async function generateMetadata({ params }: PageProps<'/articles/[slug]'>): Promise<Metadata> {
  const a = getArticle((await params).slug)
  if (!a) return {}
  return {
    title: { absolute: a.seo }, description: a.deck, alternates: { canonical: `/articles/${a.slug}` },
    openGraph: { type: 'article', title: a.title, description: a.deck, publishedTime: a.published, siteName: 'MaxonOptics' },
  }
}

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
const READ = { full: '', abstract: 'We could read only the published abstract.', secondary: 'We could not read this paper itself. We cite it as later work describes it.' }

const JsonLd = ({ data }: { data: object }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />

async function ArticlePage({ slug }: { slug: string }) {
  const a = getArticle(slug)
  if (!a) notFound()
  const all = getArticles()
  const [content, items] = await Promise.all([renderArticle(a.body), getItems()])
  const stop = STOPS.find((s) => s.id === a.stop)!
  const next = all[(all.findIndex((x) => x.slug === slug) + 1) % all.length]
  const related = a.related.map((s) => all.find((x) => x.slug === s)).filter((x) => x !== undefined)
  const gear = a.gear.flatMap((g) => { const item = items.find((i) => i.handle === g.handle); return item ? [{ item, why: g.why }] : [] })
  const org = { '@type': 'Organization', name: 'MaxonOptics' }

  return (
    <article>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.deck, datePublished: a.published, author: org, publisher: org, citation: a.sources.map((s) => ({ '@type': 'CreativeWork', name: s.title, url: s.url })) }} />
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Home', '/'], ['Articles', '/articles'], [a.title, `/articles/${slug}`]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }} />
      <header className="night art-head">
        <div className="wrap art-head-in">
          <div className="pb-9">
            <Crumbs trail={[{ href: '/', label: 'Home' }, { href: '/articles', label: 'Articles' }, { href: `/articles#${stop.id}`, label: stop.title }]} />
            <h1 className="h-hero mt-3 !text-[clamp(1.9rem,4vw,3.1rem)]">{a.title}</h1>
            <p className="mt-5 text-[var(--night-ink)]">By MaxonOptics, {day(a.published)}. {a.minutes} minute read, {a.sources.length} {a.sources.length === 1 ? 'source' : 'sources'}.</p>
          </div>
          <div className="art-slice" aria-hidden><LightPath slice={a.stop} hot={slug} /></div>
        </div>
      </header>

      <div className="wrap art-grid">
        <Toc headings={[...a.headings, { id: 'sources', text: 'Sources' }]} />
        <div className="art-body">
          <div className="answer"><p className="font-[650]">The short answer</p><p className="mt-1.5 text-[18px] leading-[1.55]">{a.answer}</p></div>
          <div className="art">{content}</div>

          {gear.length > 0 && (
            <section className="mt-12" aria-labelledby="gear-h">
              <h2 id="gear-h" className="h-sec">Gear this touches</h2>
              {isConceptStore() && <p className="dim mt-1">Sample products from our concept catalog. They show the type of part, and we have not tested them.</p>}
              <ul className="mt-3">{gear.map(({ item, why }) => (
                <li key={item.handle} className="grid grid-cols-[88px_1fr] items-center gap-4 border-b border-[var(--line)] py-3">
                  <span className="plate aspect-[4/3] rounded"><Drawing item={item} /></span>
                  <span><Link href={`/products/${item.handle}`} className="link font-[600]">{item.title}</Link><span className="mt-0.5 block">{why}</span></span>
                </li>
              ))}</ul>
            </section>
          )}

          <section className="mt-12" aria-labelledby="sources">
            <h2 id="sources" className="h-sec">Sources</h2>
            <ol className="mt-3">{a.sources.map((s, i) => (
              <li key={s.key} id={`source-${i + 1}`} className="source"><span className="font-[650]">{i + 1}</span><span>{s.authors} ({s.year}). <a href={s.url} className="link">{s.title}</a>. {s.where}. {READ[s.read] && <span className="dim">{READ[s.read]}</span>}</span></li>
            ))}</ol>
            <p className="small dim mt-3">Charts and calculators are our own work from the published formulas and figures above. We have not run telescope tests of our own.</p>
          </section>

          <nav className="mt-12" aria-label="More articles">
            <h2 className="h-sec">Read next</h2>
            <ul className="mt-3">{[...related, ...(related.includes(next) ? [] : [next])].map((r) => (
              <li key={r.slug} className="border-b border-[var(--line)] first:border-t"><Link href={`/articles/${r.slug}`} className="group flex items-center justify-between gap-5 py-3.5"><span><span className="block text-[16.5px] font-[650] leading-snug group-hover:underline">{r.title}</span><span className="dim">{r.deck}</span></span><ArrowRight className="size-5 shrink-0 text-[var(--act)]" strokeWidth={1.75} aria-hidden /></Link></li>
            ))}</ul>
            <Link href="/articles" className="btn btn-line mt-5">All articles</Link>
          </nav>
        </div>
      </div>
    </article>
  )
}

/** The shell shows at once on a click; a direct visit gets the finished page. */
export default function Page({ params }: PageProps<'/articles/[slug]'>) {
  return <Suspense fallback={<div className="min-h-dvh" />}>{params.then(({ slug }) => <ArticlePage slug={slug} />)}</Suspense>
}
