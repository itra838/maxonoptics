'use client'
// Articles that match the words typed into the site search, shown under the products.
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { filterArticles, type ArticleCard } from '@/lib/articles/stops'

export function ArticleHits({ articles }: { articles: ArticleCard[] }) {
  const q = (useSearchParams().get('q') ?? '').trim()
  const hits = q ? filterArticles(articles, { q }) : []
  if (!hits.length) return null
  return (
    <section aria-labelledby="hits-h" className="pb-16">
      <h2 id="hits-h" className="h-sec">{hits.length === 1 ? 'One article' : `${hits.length} articles`} about “{q}”</h2>
      <ul className="mt-3 max-w-[78ch]">{hits.slice(0, 6).map((a) => <li key={a.slug} className="border-b border-[var(--line)] py-3"><Link href={`/articles/${a.slug}`} className="link font-[600]">{a.title}</Link><p className="dim mt-0.5">{a.deck}</p></li>)}</ul>
      {hits.length > 6 && <p className="mt-4"><Link href={`/articles?q=${encodeURIComponent(q)}`} className="link">See all {hits.length} articles</Link></p>}
    </section>
  )
}
