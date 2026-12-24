import { Suspense } from 'react'
import { ArticleIndex, ArticleIndexStatic } from '@/components/articles/ArticleIndex'
import { getArticles, toCard } from '@/lib/articles/content'
import { JsonLd } from '@/components/seo/JsonLd'
import { pageMeta } from '@/lib/seo/meta'
import { breadcrumbLd } from '@/lib/seo/breadcrumb'
import './articles.css'

export const metadata = pageMeta({
  path: '/articles',
  title: 'Astronomy articles: follow starlight to your eye',
  description: 'What the sky, your telescope, your camera and your own eye do to starlight, explained in plain language from published research.',
})

export default function ArticlesPage() {
  const articles = getArticles().map(toCard)
  return (
    <div className="wrap pb-16 pt-6">
      <JsonLd data={breadcrumbLd([{ href: '/', label: 'Home' }, { label: 'Articles' }])} />
      <Suspense fallback={<ArticleIndexStatic articles={articles} />}><ArticleIndex articles={articles} /></Suspense>
    </div>
  )
}
