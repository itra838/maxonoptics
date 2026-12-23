import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ArticleIndex, ArticleIndexStatic } from '@/components/articles/ArticleIndex'
import { getArticles, toCard } from '@/lib/articles/content'
import './articles.css'

export const metadata: Metadata = {
  title: 'Astronomy articles: follow starlight to your eye',
  description: 'What the sky, your telescope, your camera and your own eye do to starlight, explained in plain language from published research.',
  alternates: { canonical: '/articles' },
}

export default function ArticlesPage() {
  const articles = getArticles().map(toCard)
  return (
    <div className="wrap pb-16 pt-6">
      <Suspense fallback={<ArticleIndexStatic articles={articles} />}><ArticleIndex articles={articles} /></Suspense>
    </div>
  )
}
