// Reads the finished pages of a build the way a search engine does, and lists what is wrong.
//   npx next build && npx tsx scripts/check-seo.ts          (normal build)
//   npm run build:cloudflare && npx tsx scripts/check-seo.ts out
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { SITE_URL } from '@/lib/seo/site'

const dir = process.argv[2] ?? path.join('.next', 'server', 'app')
const problems: string[] = []
const read = (...names: string[]) => { const f = names.map((n) => path.join(dir, n)).find(existsSync); return f ? readFileSync(f, 'utf8') : '' }
const text = (s = '') => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')

const sitemap = read('sitemap.xml.body', 'sitemap.xml')
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => text(m[1]))
if (!urls.length) problems.push('sitemap.xml is missing or empty')
if (!read('robots.txt.body', 'robots.txt').includes(`Sitemap: ${SITE_URL}/sitemap.xml`)) problems.push('robots.txt does not point at the sitemap')

const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/'))
  .filter((f) => f.endsWith('.html') && !/(^|\/)(_|404|500|\[)/.test(f))
const listed = new Set<string>(), titles = new Map<string, string>()
const links = new Map<string, Set<string>>()
for (const file of files) {
  const page = file === 'index.html' ? '/' : `/${file.replace(/(\/index)?\.html$/, '')}`
  const html = readFileSync(path.join(dir, file), 'utf8')
  if (html.includes('NEXT_HTTP_ERROR_FALLBACK;404')) continue // answers "not found", such as a brand with nothing in the store
  const bad = (what: string) => problems.push(`${page}: ${what}`)
  const all = (re: RegExp) => [...html.matchAll(re)].map((m) => text(m[1]))
  const head = html.slice(0, html.indexOf('</head>'))
  const title = all(/<title>([^<]*)<\/title>/g), robots = all(/<meta name="robots" content="([^"]*)"/g)
  const canonical = all(/<link rel="canonical" href="([^"]*)"/g), url = page === '/' ? SITE_URL : `${SITE_URL}${page}`
  if (title.length !== 1) bad(`${title.length} titles`)
  if (all(/<meta name="description" content="([^"]+)"/g).length !== 1) bad('no single description')
  if (canonical.length !== 1 || canonical[0].replace(/\/$/, '') !== url) bad(`canonical is ${canonical}`)
  if (robots.length !== 1) bad(`${robots.length} robots tags`)
  if (!head.includes('rel="canonical"') || !head.includes('name="robots"')) bad('tags are outside <head>')
  const picture = all(/<meta property="og:image" content="([^"]*)"/g)[0]
  if (!picture?.startsWith(SITE_URL)) bad('no sharing picture')
  else if (!existsSync(path.join('public', new URL(picture).pathname))) bad(`sharing picture ${picture} does not exist`)
  for (const raw of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { const d = JSON.parse(raw[1]); if (d['@context'] !== 'https://schema.org' || !d['@type']) bad('structured data without a type') } catch { bad('structured data is not valid JSON') }
  }
  const index = robots[0]?.startsWith('index')
  if (index) {
    listed.add(url)
    if (titles.has(title[0])) bad(`same title as ${titles.get(title[0])}`)
    titles.set(title[0], page)
    if ((html.match(/<h1[\s>]/g) ?? []).length < 1) bad('no main heading')
    if (!html.includes('application/ld+json')) bad('no structured data')
  }
  links.set(url, new Set(all(/<a [^>]*href="(\/[^"#?]*)/g).map((h) => (h === '/' ? SITE_URL : SITE_URL + h))))
}
const known = new Set(urls.map((u) => u.replace(/\/$/, '')))
for (const u of listed) if (!known.has(u)) problems.push(`${u} may be listed but is not in the sitemap`)
for (const u of known) {
  if (!listed.has(u)) problems.push(`${u} is in the sitemap but is missing or hidden`)
  if (![...links].some(([from, to]) => from !== u && to.has(u))) problems.push(`${u} has no link from any other page`)
}
console.log(`${files.length} pages read, ${listed.size} open to search engines, ${urls.length} in the sitemap`)
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1 } else console.log('No problems found')
