import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { ProductCard } from '@/components/store/bits'
import { getItems, getMenu, slim } from '@/components/store/data'
import { Drawing } from '@/components/store/Drawing'
import { FitHero } from '@/components/store/FitHero'
import { Photo } from '@/components/store/Photo'
import { isCooled, n, payload, usd, type StoreItem } from '@/lib/store/item'
import { photo, PILLAR_PHOTO, SETUP_PHOTO } from '@/lib/store/photos'
import { getArticle } from '@/lib/articles/content'
import { getSampleRatings } from '@/lib/store/reviews'
import { buildSetups } from '@/lib/store/setups'
import { RIG_MIN, RIG_PARTS, RIG_RETURN_DAYS } from '@/lib/store/shipping'
import { TOOLS } from '@/lib/store/site'

const FACE: Record<string, string[]> = {
  telescopes: ['velmora-vt-102-f-7-apo-triplet', 'askar-91f'],
  mounts: ['drexmoor-harmonic-h15', 'zwo-am5n-tc40-tripod'],
  astrophotography: ['quorvane-q571c-pro-cooled-color-camera', 'zwo-asi2600mc-pro'],
  solar: ['osterfell-herschel-wedge-2in', 'baader-mark-ii-2in-cool-ceramic-herschel-photo'],
  accessories: ['quorvane-filter-wheel-7-36-mm', 'optolong-l-extreme-2in-7nm'],
}
const pickOne = (all: StoreItem[], handles: string[]) => handles.map((h) => all.find((i) => i.handle === h)).find(Boolean)

const READS = ['averted-vision', 'mirror-cooling', 'narrowband-filters-fast-telescopes']

export default async function Home() {
  const [all, menu, ratings] = await Promise.all([getItems(), getMenu(), getSampleRatings()])
  const setups = buildSetups(all)
  const scopes = all.filter((i) => i.kind === 'scope' && i.x.design !== 'dobsonian' && i.o.focal_length_mm)
  const mounts = all.filter((i) => i.kind === 'mount' && payload(i))
  const cameras = all.filter((i) => i.kind === 'camera' && isCooled(i) && i.x.sensor)
  const ladder = [...mounts].filter((m) => m.stock.canBuy).sort((a, b) => payload(a)! - payload(b)!)
  const rungs = ladder.filter((m, k) => k === 0 || payload(m)! > payload(ladder[k - 1])!).slice(0, 9)
  // Open on a setup with a telescope, mount and camera: one that needs nothing else if there is one.
  const full = setups.map((s) => ({ s, items: s.parts.map((p) => p.item) })).filter(({ items }) => [scopes, mounts, cameras].every((l) => items.some((i) => l.includes(i))) && !items.some((i) => i.kind === 'corrector'))
  const opener = full.find(({ s }) => s.facts.every((f) => f.fit === 'fits')) ?? full[0]
  const start = [scopes, mounts, cameras].map((l) => (opener?.items.find((i) => l.includes(i)) ?? l[0]).handle) as [string, string, string]
  const top = Math.max(...rungs.map((r) => payload(r)!))
  const ready = ['scope', 'camera', 'mount', 'filter', 'smart', 'solar-scope', 'wedge', 'eyepiece'].flatMap((k) => all.filter((i) => i.kind === k && i.stock.mode === 'in_stock').sort((a, b) => Number(Boolean(ratings[b.handle])) - Number(Boolean(ratings[a.handle]))).slice(0, 1))

  return (
    <>
      <section className="night hero bg-[var(--night)] text-white">
        <div className="hero-photo"><Photo photo={photo('hero')} eager sizes="(min-width: 900px) 68vw, 100vw" /></div>
        <div className="wrap hero-text">
          <div>
            <h1 className="h-hero">Know it fits before you buy it.</h1>
            <p className="mt-5 max-w-[44ch] text-[17px] text-[var(--night-ink)]">Telescopes, mounts and cameras, checked against each other for load, thread, spacing and sensor size.</p>
            <div className="mt-6 flex flex-col items-start gap-3 sm:flex-row">
              <Link href="/setups" className="btn btn-act">See complete setups</Link>
              <Link href="/rig" className="btn btn-night">Check gear I own</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="night bg-[var(--night-2)] text-white" aria-labelledby="try-h">
        <div className="wrap sec grid items-start gap-x-14 gap-y-6 lg:grid-cols-[0.62fr_1fr]">
          <div><h2 id="try-h" className="h-sec">Try it with three parts</h2><p className="mt-2 max-w-[44ch] text-[var(--night-ink)]">Change the telescope, the mount or the camera. The drawing is to scale, and each answer shows the numbers behind it.</p></div>
          <FitHero scopes={scopes.map(slim)} mounts={mounts.map(slim)} cameras={cameras.map(slim)} start={start} />
        </div>
      </section>

      <section className="wrap sec" aria-labelledby="shop-h">
        <h2 id="shop-h" className="h-sec">Shop by what decides the fit</h2>
        <ul className="mt-5 border-t border-[var(--line)]">
          {menu.map((p) => {
            const face = pickOne(all, FACE[p.handle] ?? [])
            return (
              <li key={p.handle} className="grid grid-cols-[104px_1fr] items-center gap-x-5 gap-y-2 border-b border-[var(--line)] py-4 md:grid-cols-[200px_220px_1fr]">
                <Link href={`/collections/${p.handle}`} tabIndex={-1} aria-hidden className="plate aspect-[4/3] rounded">{all[0]?.placeholder ? <Photo photo={photo(PILLAR_PHOTO[p.handle])} decorative /> : face && <Drawing item={face} />}</Link>
                <div><h3 className="h-sub !text-[1.2rem]"><Link href={`/collections/${p.handle}`} className="tlink">{p.title}</Link></h3><p className="small dim">{p.line}. {p.count} products.</p></div>
                <ul className="col-span-2 flex flex-wrap gap-2 md:col-span-1">
                  {p.groups.flatMap((g) => g.links).slice(0, 9).map((l) => <li key={l.label}><Link href={`/collections/${p.handle}?${l.params}`} className="btn btn-quiet btn-sm !font-[550]">{l.label}</Link></li>)}
                </ul>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="bg-[var(--wash)]" aria-labelledby="setups-h">
        <div className="wrap sec">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h2 id="setups-h" className="h-sec">Complete setups, by what you want to do</h2><p className="dim mt-1">Every part is checked against the others, with the numbers shown.</p></div>
            <Link href="/setups" className="link inline-flex min-h-11 items-center">All setups</Link>
          </div>
          <ul className="mt-5 grid gap-x-8 md:grid-cols-2">
            {setups.map((s) => (
              <li key={s.slug} className="border-t border-[var(--line-2)]">
                <Link href={`/setups/${s.slug}`} className="group grid grid-cols-[88px_1fr_auto] items-center gap-4 py-4 sm:grid-cols-[120px_1fr_auto]">
                  <span className="plate aspect-[4/3] rounded">{SETUP_PHOTO[s.slug] ? <Photo photo={photo(SETUP_PHOTO[s.slug])} decorative /> : <Drawing item={s.parts[0].item} />}</span>
                  <span><span className="block text-[16.5px] font-[650] leading-snug group-hover:underline">{s.goal}</span><span className="small dim">{s.parts.filter((p) => ['Telescope', 'Mount', 'Camera', 'Solar telescope', 'Solar telescope and mount', 'Eyepiece'].includes(p.role)).map((p) => p.item.title).join(', ')}</span></span>
                  <span className="flex items-center gap-2 text-[17px] font-[650]">{usd(s.total)}<ArrowRight className="size-4 text-[var(--act)]" strokeWidth={2} aria-hidden /></span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid items-center gap-x-10 gap-y-3 rounded-lg bg-white p-5 md:grid-cols-[1fr_auto]">
            <div><h3 className="h-sub">Buy the rig together and all of it ships free</h3><p className="mt-1 max-w-[70ch]">A telescope or mount plus {RIG_PARTS - 1} other parts, {usd(RIG_MIN)} or more, with nothing that clashes. That includes heavy mounts that normally go by freight, and you get {RIG_RETURN_DAYS} days to return any of it.</p></div>
            <Link href="/help#rig-offer" className="btn btn-line">How it works</Link>
          </div>
        </div>
      </section>

      <section className="wrap sec grid gap-x-14 gap-y-6 lg:grid-cols-[0.62fr_1fr]" aria-labelledby="ladder-h">
        <div>
          <h2 id="ladder-h" className="h-sec">Mounts, by what they carry</h2>
          <p className="dim mt-2 max-w-[44ch]">Weigh the telescope, camera, guiding and rings together. For long exposures, stay near two thirds of the rating.</p>
          <Link href="/collections/mounts" className="btn btn-line mt-5">Compare all mounts</Link>
        </div>
        <ul>
          {rungs.map((m) => (
            <li key={m.handle}>
              <Link href={`/products/${m.handle}`} className="group block border-b border-[var(--line)] py-2.5">
                <span className="flex items-baseline justify-between gap-4"><span className="font-[600] group-hover:underline">{m.title}</span><span className="whitespace-nowrap"><b className="font-[650]">{n(payload(m)!)} lb</b><span className="dim ml-3 hidden sm:inline">{usd(m.price)}</span></span></span>
                <span className="mt-1.5 block h-1.5 bg-[var(--wash)]" aria-hidden><span className="block h-full bg-[var(--draw-ink)]" style={{ width: `${(payload(m)! / top) * 100}%` }} /></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap pb-14" aria-labelledby="ready-h">
        <h2 id="ready-h" className="h-sec mb-5">In stock now</h2>
        <div className="grid-cards">{ready.map((i) => <ProductCard key={i.handle} item={i} rating={ratings[i.handle]} />)}</div>
      </section>

      <section className="rule" aria-labelledby="reads-h">
        <div className="wrap sec grid gap-x-14 gap-y-6 lg:grid-cols-[0.62fr_1fr]">
          <div><h2 id="reads-h" className="h-sec">What happens to starlight on its way to you</h2><p className="dim mt-2 max-w-[44ch]">Plain-language articles built on published research, with the sources listed and calculators for your own gear.</p><Link href="/articles" className="btn btn-line mt-5">All articles</Link></div>
          <ul>{READS.map((slug) => getArticle(slug)).filter((a) => a !== undefined).map((a) => <li key={a.slug} className="border-b border-[var(--line)] first:border-t"><Link href={`/articles/${a.slug}`} className="group flex items-center justify-between gap-6 py-4"><span><span className="block text-[17px] font-[650] leading-snug group-hover:underline">{a.title}</span><span className="dim">{a.deck}</span></span><ArrowRight className="size-5 shrink-0 text-[var(--act)]" strokeWidth={1.75} aria-hidden /></Link></li>)}</ul>
        </div>
      </section>

      <section className="night relative isolate overflow-hidden bg-[var(--night-2)] text-white" aria-labelledby="tools-h">
        <div className="sky-photo"><Photo photo={photo('sky-andromeda')} decorative sizes="100vw" /></div>
        <div className="wrap sec grid gap-x-14 gap-y-6 lg:grid-cols-[0.62fr_1fr]">
          <div><h2 id="tools-h" className="h-sec">Plan the night, not just the purchase</h2><p className="mt-2 max-w-[44ch] text-[var(--night-ink)]">Both tools are free, with no account.</p></div>
          <ul>
            {TOOLS.map((t) => <li key={t.href} className="border-b border-[var(--night-line)] first:border-t"><Link href={t.href} className="group flex items-center justify-between gap-6 py-4"><span><span className="block text-[17px] font-[650] group-hover:underline">{t.title}</span><span className="text-[var(--night-ink)]">{t.line}</span></span><ArrowRight className="size-5 shrink-0 text-[#9dbbff]" strokeWidth={1.75} aria-hidden /></Link></li>)}
          </ul>
        </div>
      </section>
    </>
  )
}
