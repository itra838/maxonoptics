import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ArrowRight } from 'lucide-react'
import { renderArticle } from '@/components/articles/mdx'
import { Thumb } from '@/components/articles/Thumb'
import { Toc } from '@/components/articles/Toc'
import { JsonLd } from '@/components/seo/JsonLd'
import { Crumbs } from '@/components/store/bits'
import { getItems } from '@/components/store/data'
import { Drawing } from '@/components/store/Drawing'
import { getArticle, getArticles } from '@/lib/articles/content'
import { STOPS } from '@/lib/articles/stops'
import { thumbFor } from '@/lib/articles/thumbs'
import { isConceptStore } from '@/lib/commerce'
import { pageMeta, shareImage } from '@/lib/seo/meta'
import { breadcrumbLd } from '@/lib/seo/breadcrumb'
import { articleLd, isoDate } from '@/lib/seo/schema'
import '../articles.css'

export async function generateStaticParams() {
  return getArticles().map((a) => ({ slug: a.slug }))
}

export async function generateMetadata({ params }: PageProps<'/articles/[slug]'>): Promise<Metadata> {
  const a = getArticle((await params).slug)
  if (!a) return {}
  return pageMeta({
    path: `/articles/${a.slug}`, title: a.seo, absolute: true, shareTitle: a.title, description: a.deck,
    image: shareImage(`articles/${a.slug}`, `${a.number} ${a.numberLabel}`),
    article: { published: isoDate(a.published), modified: isoDate(a.updated ?? a.published) },
  })
}

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
const READ = { full: '', abstract: 'We could read only the published abstract.', secondary: 'We could not read this paper itself. We cite it as later work describes it.' }

async function ArticlePage({ slug }: { slug: string }) {
  const a = getArticle(slug)
  if (!a) notFound()
  const all = getArticles()
  const [content, items] = await Promise.all([renderArticle(a.body), getItems()])
  const stop = STOPS.find((s) => s.id === a.stop)!
  const next = all[(all.findIndex((x) => x.slug === slug) + 1) % all.length]
  const related = a.related.map((s) => all.find((x) => x.slug === s)).filter((x) => x !== undefined)
  const gear = a.gear.flatMap((g) => { const item = items.find((i) => i.handle === g.handle); return item ? [{ item, why: g.why }] : [] })
  const pic = thumbFor(slug)

  return (
    <article>
      <JsonLd data={articleLd(a)} />
      <JsonLd data={breadcrumbLd([{ href: '/', label: 'Home' }, { href: '/articles', label: 'Articles' }, { label: a.title }])} />
      <header className="night art-head">
        <div className="wrap art-head-in">
          <div className="pb-9">
            <Crumbs trail={[{ href: '/', label: 'Home' }, { href: '/articles', label: 'Articles' }, { href: `/articles#${stop.id}`, label: stop.title }]} data={false} />
            <h1 className="h-hero mt-3 !text-[clamp(1.9rem,4vw,3.1rem)]">{a.title}</h1>
            <p className="mt-5 text-[var(--night-ink)]">By MaxonOptics, {day(a.published)}{a.updated && `, updated ${day(a.updated)}`}. {a.minutes} minute read, {a.sources.length} {a.sources.length === 1 ? 'source' : 'sources'}.</p>
          </div>
          <figure className="art-photo">
            <Thumb slug={slug} alt={pic.alt} eager sizes="(min-width: 1240px) 550px, (min-width: 900px) 46vw, 100vw" />
            <figcaption>{pic.caption} {pic.by === 'MaxonOptics' ? 'Picture: MaxonOptics.' : <>Photo: {pic.by.replace(/\.$/, '')}. <Link href="/help/photos">Credits</Link></>}</figcaption>
          </figure>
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
              <li key={r.slug} className="border-b border-[var(--line)] first:border-t"><Link href={`/articles/${r.slug}`} className="group flex items-center gap-4 py-3.5"><Thumb slug={r.slug} sizes="112px" className="next-pic self-start" /><span className="min-w-0 flex-1"><span className="block text-[16.5px] font-[650] leading-snug group-hover:underline">{r.title}</span><span className="dim hidden sm:block">{r.deck}</span></span><ArrowRight className="size-5 shrink-0 text-[var(--act)]" strokeWidth={1.75} aria-hidden /></Link></li>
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
