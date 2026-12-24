import Link from 'next/link'
import { Crumbs } from '@/components/store/bits'
import { Photo } from '@/components/store/Photo'
import { Thumb } from '@/components/articles/Thumb'
import credits from '@/data/store/photo-credits.json'
import { getArticle } from '@/lib/articles/content'
import { thumbCredits } from '@/lib/articles/thumbs'
import { photo, PHOTO_IDS } from '@/lib/store/photos'
import { pageMeta } from '@/lib/seo/meta'

export const metadata = pageMeta({ path: '/help/photos', title: 'Photo credits', description: 'Who took each photo in the store and the articles, its license and where it came from.' })

export default function Page() {
  return (
    <div className="wrap pb-16">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { href: '/help', label: 'Help' }, { label: 'Photo credits' }]} />
      <h1 className="h-page">Photo credits</h1>
      <p className="prose mt-2">These store photos come from Wikimedia Commons, under licenses that allow free use. Thank you to everyone who shared them. They show the type of gear we list, not the exact products, and using them doesn&apos;t mean the photographers or the makers of the gear endorse this store.</p>
      <p className="prose mt-2">We cropped and resized the photos, and blurred some lettering. Our versions of photos under a ShareAlike license are shared under that same license.</p>
      <ul className="mt-7 grid gap-x-10 md:grid-cols-2">
        {PHOTO_IDS.map((id) => {
          const c = credits[id]
          return (
            <li key={id} className="grid grid-cols-[96px_1fr] gap-4 border-t border-[var(--line)] py-4">
              <div className="plate aspect-[4/3] self-start rounded"><Photo photo={photo(id)} sizes="96px" /></div>
              <div className="min-w-0 small [overflow-wrap:anywhere]">
                <p className="font-[600]"><a href={c.source} className="link">{c.title}</a></p>
                <p>By {c.author}. <a href={c.licenseUrl} className="link">{c.license}</a></p>
                <p className="dim">Changes: {c.changes}.</p>
              </div>
            </li>
          )
        })}
      </ul>
      <h2 id="articles" className="h-page mt-14">Article pictures</h2>
      <p className="prose mt-2">These come from NASA and its partners, and NASA does not endorse this store. Other article photos are on the list above. Pictures without a credit are our own drawings and calculations.</p>
      <ul className="mt-7 grid gap-x-10 md:grid-cols-2">
        {thumbCredits().map(({ slug, credit: c }) => (
          <li key={slug} className="grid grid-cols-[96px_1fr] gap-4 border-t border-[var(--line)] py-4">
            <Thumb slug={slug} sizes="96px" className="self-start rounded" />
            <div className="min-w-0 small [overflow-wrap:anywhere]">
              <p className="font-[600]"><a href={c.source} className="link">{c.title}</a></p>
              <p>By {c.author}. <a href={c.licenseUrl} className="link">{c.license}</a></p>
              <p className="dim">In <Link href={`/articles/${slug}`} className="link">{getArticle(slug)?.title}</Link>. Changes: {c.changes}.</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
