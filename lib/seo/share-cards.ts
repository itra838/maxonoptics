// What each sharing picture says. scripts/build-share-images.tsx draws them into public/og. Server only.
import { createHash } from 'node:crypto'
import path from 'node:path'
import { getArticles } from '@/lib/articles/content'
import type { StopId } from '@/lib/articles/stops'
import { SUITE_TOOLS } from '@/lib/suite/tools'

export interface ShareCard { name: string; slug: string; big: string; small: string; title: string; stop?: StopId }
/** What the pictures on file were drawn from, so a test can tell when one is out of date. */
export const SHARE_KEYS = path.join(process.cwd(), 'data', 'seo', 'share-images.json')

export const shareCards = (): ShareCard[] => [
  { name: 'default', slug: 'default', big: 'MaxonOptics', small: 'Free astronomy tools and articles', title: 'Clearer, better-planned nights under the stars' },
  { name: 'tools/suite', slug: 'suite', big: 'Free tools', small: 'Maxon Astronomy Suite', title: 'Plan the night, check the gear, and power it through the cold' },
  ...SUITE_TOOLS.map((t) => ({ name: `tools/${t.slug}`, slug: t.slug, big: t.name, small: 'Free astronomy tool', title: t.tagline })),
  ...getArticles().map((a) => ({ name: `articles/${a.slug}`, slug: a.slug, big: a.number, small: a.numberLabel, title: a.title, stop: a.stop })),
]
export const cardKey = (c: ShareCard) => createHash('sha256').update(JSON.stringify(c)).digest('hex').slice(0, 12)
