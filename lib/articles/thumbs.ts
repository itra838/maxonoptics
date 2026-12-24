// The picture at the top of each article and on its cards. Files: public/articles/<slug>.webp (1200 x 675) and
// <slug>-s.webp (640 x 360). A picture is a NASA photo (`credit`), a photo the store already credits (`photo`), or,
// with neither, our own drawing or calculation. Credits show on /help/photos.
import data from '@/data/articles/thumbs.json'
import credits from '@/data/store/photo-credits.json'

export interface ThumbCredit { title: string; author: string; license: string; licenseUrl: string; source: string; changes: string }
interface Entry { alt: string; caption: string; credit?: ThumbCredit; photo?: keyof typeof credits }
const all = data as Record<string, Entry>

export interface Thumb { url: string; small: string; alt: string; width: number; height: number; caption: string; by: string }
export const THUMB_SLUGS = Object.keys(all)
export const thumbUrl = (slug: string) => ({ url: `/articles/${slug}.webp`, small: `/articles/${slug}-s.webp`, width: 1200, height: 675 })

export function thumbFor(slug: string): Thumb {
  const t = all[slug]
  if (!t) throw new Error(`No picture for the article "${slug}" in data/articles/thumbs.json`)
  const by = t.credit?.author ?? (t.photo && credits[t.photo].author) ?? 'MaxonOptics'
  return { ...thumbUrl(slug), alt: t.alt, caption: t.caption, by }
}
/** Pictures that come from someone else and are not on the store's own photo list. */
export const thumbCredits = () => Object.entries(all).flatMap(([slug, t]) => (t.credit ? [{ slug, credit: t.credit }] : []))
