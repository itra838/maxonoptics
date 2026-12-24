// Reads the articles in content/articles. Server only.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import readingTime from 'reading-time'
import { z } from 'zod'
import { SOURCES, type Source, type SourceKey } from './sources'
import { GOALS, STOPS, type ArticleCard } from './stops'

const ids = <T extends string>(list: readonly { id: T }[]) => z.enum(list.map((l) => l.id) as [T, ...T[]])
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const schema = z.object({
  title: z.string().max(80),
  /** The browser-tab and search title, without the brand. */
  seo: z.string().min(40).max(60),
  deck: z.string().min(70).max(160),
  answer: z.string(),
  stop: ids(STOPS),
  goals: z.array(ids(GOALS)).min(1),
  number: z.string().max(9),
  numberLabel: z.string().max(60),
  order: z.number(),
  published: day,
  /** The day of the last real change to the text. Search engines read it, so leave it alone for a typo. */
  updated: day.optional(),
  terms: z.string(),
  gear: z.array(z.object({ handle: z.string(), why: z.string() })).max(4),
  related: z.array(z.string()).min(2).max(3),
}).strict()

export interface Heading { id: string; text: string }
export interface Article extends z.infer<typeof schema> { slug: string; body: string; minutes: number; headings: Heading[]; sources: (Source & { key: SourceKey })[] }

export const slugify = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const DIR = path.join(process.cwd(), 'content', 'articles')
const CITE = /\[\^([a-z0-9, ]+)\]/g

function read(file: string): Article {
  const { data, content } = matter(readFileSync(path.join(DIR, file), 'utf8').replaceAll('\r\n', '\n')) // Git may check these out with Windows line ends
  const parsed = schema.safeParse(data)
  if (!parsed.success) throw new Error(`content/articles/${file}: ${z.prettifyError(parsed.error)}`)
  // Sources are numbered in the order the text first mentions them.
  const keys: SourceKey[] = []
  const body = content.replace(CITE, (_, list: string) => {
    const nums = list.split(',').map((raw) => {
      const key = raw.trim() as SourceKey
      if (!(key in SOURCES)) throw new Error(`content/articles/${file}: unknown source "${key}"`)
      if (!keys.includes(key)) keys.push(key)
      return keys.indexOf(key) + 1
    })
    return `<Cite nums="${nums.join(',')}" />`
  })
  return {
    ...parsed.data, slug: file.replace(/\.mdx$/, ''), body,
    minutes: Math.max(1, Math.round(readingTime(content.replace(/<[^>]+>/g, ''), { wordsPerMinute: 220 }).minutes)),
    headings: [...content.matchAll(/^## (.+)$/gm)].map(([, text]) => ({ id: slugify(text), text })),
    sources: keys.map((key) => ({ key, ...SOURCES[key] })),
  }
}

let cache: Article[] | undefined
/** All articles in the order the light meets them. */
export function getArticles(): Article[] {
  if (cache && process.env.NODE_ENV === 'production') return cache
  const at = (a: Article) => STOPS.findIndex((s) => s.id === a.stop) * 100 + a.order
  return (cache = readdirSync(DIR).filter((f) => f.endsWith('.mdx')).map(read).sort((a, b) => at(a) - at(b)))
}
export const getArticle = (slug: string) => getArticles().find((a) => a.slug === slug)
/** Articles that point at a product, for the link back from the product page. */
export const articlesFor = (handle: string) => getArticles().filter((a) => a.gear.some((g) => g.handle === handle))

export const toCard = ({ slug, title, deck, stop, goals, number, numberLabel, minutes, terms, headings }: Article): ArticleCard =>
  ({ slug, title, deck, stop, goals, number, numberLabel, minutes, terms: `${terms} ${headings.map((h) => h.text).join(' ')}` })
