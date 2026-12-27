import Link from 'next/link'
import { ArrowRight, BadgeCheck, PackageCheck, Play, ShieldCheck, Truck } from 'lucide-react'
import { ProductCard, Stars } from '@/components/store/bits'
import { BrandLogo } from '@/components/store/BrandLogo'
import { getItems, slim } from '@/components/store/data'
import { Drawing } from '@/components/store/Drawing'
import { FitHero } from '@/components/store/FitHero'
import { Photo } from '@/components/store/Photo'
import { Poster } from '@/components/store/Poster'
import { Shelves } from '@/components/store/Shelves'
import { ToolArt } from '@/components/store/ToolArt'
import { getArticle, getArticles } from '@/lib/articles/content'
import { isConceptStore } from '@/lib/commerce'
import { BRANDS } from '@/lib/store/brands'
import { BEST_SELLER_NOTE, BEST_SELLERS, TOP_PICKS } from '@/lib/store/featured'
import { discount } from '@/lib/store/facets'
import { isCooled, payload, usd, type StoreItem } from '@/lib/store/item'
import { photo, SETUP_PHOTO, type PhotoId } from '@/lib/store/photos'
import { getSampleRatings, getSampleReviews } from '@/lib/store/reviews'
import { buildSetups } from '@/lib/store/setups'
import { FREE_OVER, PARCEL_LB, RETURN_DAYS, RIG_MIN, RIG_PARTS, RIG_RETURN_DAYS } from '@/lib/store/shipping'
import { FEATURED_ARTICLES, TOOLS } from '@/lib/store/site'
import { JsonLd } from '@/components/seo/JsonLd'
import { pageMeta } from '@/lib/seo/meta'
import { siteLd } from '@/lib/seo/schema'
import { INTRO_VIDEO } from '@/lib/suite/intro-video'
import './home.css'

export const metadata = pageMeta({
  path: '/', title: 'MaxonOptics: telescopes and astrophotography gear, checked to fit', absolute: true,
  description: 'Telescopes, mounts, cameras and the parts between them. Every product is checked against your rig before you buy.',
})

const TRUST = [
  { icon: BadgeCheck, title: 'Checked to fit', text: 'Every part is checked against your gear', href: '/help#fit' },
  { icon: Truck, title: `Free shipping over ${usd(FREE_OVER)}`, text: `Lower 48 states, boxes up to ${PARCEL_LB} lb`, href: '/help#shipping' },
  { icon: PackageCheck, title: `${RETURN_DAYS}-day returns`, text: 'Opened or not, with no restocking fee', href: '/help#returns' },
  { icon: ShieldCheck, title: 'Two-year warranty', text: 'From us, on everything', href: '/help#warranty' },
]

const CATEGORIES: { title: string; pillar: string; params?: string; photo: PhotoId; is: (i: StoreItem) => boolean }[] = [
  { title: 'Smart telescopes', pillar: 'telescopes', params: 'design=smart-telescope', photo: 'smart-telescope', is: (i) => i.kind === 'smart' },
  { title: 'Cameras', pillar: 'astrophotography', params: 'category=cameras', photo: 'camera-cooled', is: (i) => i.kind === 'camera' },
  { title: 'Mounts', pillar: 'mounts', photo: 'mount-eq-heavy', is: (i) => i.pillar === 'mounts' },
  { title: 'Eyepieces', pillar: 'accessories', params: 'category=eyepieces', photo: 'eyepiece-wide', is: (i) => i.kind === 'eyepiece' },
  { title: 'Filters', pillar: 'accessories', params: 'category=filters', photo: 'filters-mounted', is: (i) => i.kind === 'filter' && i.pillar === 'accessories' },
  { title: 'Solar', pillar: 'solar', photo: 'solar-telescope', is: (i) => i.pillar === 'solar' },
]
const BUDGETS = [['For beginners', 'for=beginners'], ['Under $300', 'price=under-100&price=100-to-299'], ['$300 to $749', 'price=300-to-749'], ['$750 to $1,499', 'price=750-to-1-499']]

const GOALS = ['backyard-visual', 'planet-video-rig', 'city-nebula-rig', 'watch-the-sun']

/** Which sample reviews to show, by product and reviewer. */
const QUOTES = [['tarnfield-classic-8in-dobsonian', 'Megan H.'], ['velmora-scout-60-smart-telescope', 'Angela D.'], ['drexmoor-harmonic-h10', 'Tessa B.'], ['brackwater-magnetic-filter-drawer-m48', 'Nadia P.']]

export default async function Home() {
  const [all, ratings] = await Promise.all([getItems(), getSampleRatings()])
  const setups = buildSetups(all)
  const scopes = all.filter((i) => i.kind === 'scope' && i.x.design !== 'dobsonian' && i.o.focal_length_mm)
  const mounts = all.filter((i) => i.kind === 'mount' && payload(i))
  const cameras = all.filter((i) => i.kind === 'camera' && isCooled(i) && i.x.sensor)
  // Open on a setup with a telescope, mount and camera: one that needs nothing else if there is one.
  const full = setups.map((s) => ({ s, items: s.parts.map((p) => p.item) })).filter(({ items }) => [scopes, mounts, cameras].every((l) => items.some((i) => l.includes(i))) && !items.some((i) => i.kind === 'corrector'))
  const opener = full.find(({ s }) => s.facts.every((f) => f.fit === 'fits')) ?? full[0]
  const start = [scopes, mounts, cameras].map((l) => (opener?.items.find((i) => l.includes(i)) ?? l[0]).handle) as [string, string, string]

  const pick = (handles: string[]) => handles.map((h) => all.find((i) => i.handle === h)).filter((i) => i !== undefined)
  // The biggest discount on each kind of product under $1,500, so the row has variety and stays within reach.
  const deals = all.filter((i) => discount(i) > 0 && i.price < 1500 && i.stock.mode === 'in_stock').sort((a, b) => discount(b) - discount(a)).filter((i, k, l) => l.findIndex((j) => j.kind === i.kind) === k).slice(0, 5)
  const shelves = [
    { id: 'top', title: 'Most popular', items: pick(TOP_PICKS) },
    { id: 'telescopes', title: 'Telescopes', more: '/collections/telescopes', items: pick(BEST_SELLERS.telescopes) },
    { id: 'cameras', title: 'Astrophotography', more: '/collections/astrophotography', items: pick(BEST_SELLERS.astrophotography) },
    { id: 'mounts', title: 'Mounts', more: '/collections/mounts', items: pick(BEST_SELLERS.mounts) },
    { id: 'sale', title: 'On sale', more: '/sale', items: deals },
  ].filter((s) => s.items.length)

  const goals = GOALS.map((slug) => setups.find((s) => s.slug === slug)).filter((s) => s !== undefined)
  const quotes = (await Promise.all(QUOTES.map(async ([handle, name]) => {
    const item = all.find((i) => i.handle === handle)
    const review = item && (await getSampleReviews(item)).find((r) => r.name === name)
    return item && review ? { item, review } : null
  }))).filter((q) => q !== null)
  const brands = BRANDS.filter((b) => all.some((i) => i.vendor === b.name))
  const reads = FEATURED_ARTICLES.map(getArticle).filter((a) => a !== undefined)

  return (
    <>
      {siteLd().map((d) => <JsonLd key={String(d['@type'])} data={d} />)}
      <section className="night hero hero-home bg-[var(--night)] text-white">
        <div className="hero-photo"><Photo photo={photo('hero')} eager sizes="(min-width: 900px) 68vw, 100vw" /></div>
        <div className="wrap hero-text">
          <div>
            <h1 className="h-hero">Know it fits before you buy it.</h1>
            <p className="mt-5 max-w-[44ch] text-[17px] text-[var(--night-ink)]">Telescopes, mounts, cameras and everything between them. Shop freely, and we check that the parts work together. <b className="font-[650] text-white">Use it for {RETURN_DAYS} days, and return it opened with no restocking fee.</b></p>
            <div className="mt-6 flex flex-col items-start gap-3 sm:flex-row">
              <Link href="/collections/telescopes" className="btn btn-act">Shop telescopes</Link>
              <Link href="/choose" className="btn btn-night">Help me choose</Link>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Why shop here" className="border-b border-[var(--line)]">
        <ul className="wrap trust">
          {TRUST.map(({ icon: Icon, title, text, href }) => <li key={title}><Icon strokeWidth={1.5} aria-hidden /><div><Link href={href} className="tlink block font-[650] leading-snug">{title}</Link><p className="small dim">{text}</p></div></li>)}
        </ul>
      </section>

      <section className="wrap sec" aria-labelledby="shop-h">
        <h2 id="shop-h" className="h-sec mb-5">Shop by category</h2>
        <div className="cats">
          <div className="tile cat-lead">
            <span className="tile-fill"><Photo photo={photo('dob-truss-large')} decorative sizes="(min-width: 900px) 42vw, 100vw" /></span>
            <div className="over">
              <h3 className="!text-[1.6rem]"><Link href="/collections/telescopes" className="cover tile-t">Telescopes</Link></h3>
              <p className="mt-1">From a first tabletop scope to a serious astrograph.</p>
              <ul className="mt-3 flex flex-wrap gap-2">{BUDGETS.map(([label, params]) => <li key={label}><Link href={`/collections/telescopes?${params}`} className="chip">{label}</Link></li>)}</ul>
            </div>
          </div>
          {CATEGORIES.map((c) => {
            const count = all.filter(c.is).length
            return count > 0 && (
              <Link key={c.title} href={`/collections/${c.pillar}${c.params ? `?${c.params}` : ''}`} className="tile">
                <span className="tile-img"><Photo photo={photo(c.photo)} decorative /></span>
                <span className="tile-label"><span className="tile-t font-[650]">{c.title}</span><span className="small dim">{count}</span></span>
              </Link>
            )
          })}
        </div>
      </section>

      <section className="wrap pb-[clamp(32px,4.5vw,56px)]" aria-labelledby="best-h">
        <div className="mb-4"><h2 id="best-h" className="h-sec">Best sellers</h2>{isConceptStore() && <p className="small dim mt-1">{BEST_SELLER_NOTE}</p>}</div>
        <Shelves label="Best sellers by type" shelves={shelves.map((s) => ({ id: s.id, title: s.title, more: s.more, body: <div className="shelf">{s.items.map((i) => <ProductCard key={i.handle} item={i} rating={ratings[i.handle]} />)}</div> }))} />
      </section>

      {goals.length > 0 && (
        <section className="bg-[var(--wash)]" aria-labelledby="goals-h">
          <div className="wrap sec">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div><h2 id="goals-h" className="h-sec">Not sure where to start? Pick what you want to see</h2><p className="dim mt-1">Each one is a complete setup, with every part already checked against the others.</p></div>
              <div className="flex flex-wrap items-center gap-x-5"><Link href="/choose" className="link inline-flex min-h-11 items-center font-[600]">Answer four questions instead</Link><Link href="/setups" className="link inline-flex min-h-11 items-center">All {setups.length} setups</Link></div>
            </div>
            <ul className="goals">
              {goals.map((s) => (
                <li key={s.slug} className="tile goal">
                  <span className="tile-fill">{SETUP_PHOTO[s.slug] ? <Photo photo={photo(SETUP_PHOTO[s.slug])} decorative sizes="(min-width: 1000px) 25vw, 50vw" /> : <Drawing item={s.parts[0].item} />}</span>
                  <div className="over"><h3 className="text-[17px]"><Link href={`/setups/${s.slug}`} className="cover tile-t">{s.goal}</Link></h3><p className="mt-1.5 text-[14px]">Everything for <b className="font-[650]">{usd(s.total)}</b></p></div>
                </li>
              ))}
            </ul>
            <div className="mt-4 grid items-center gap-x-10 gap-y-3 rounded-lg bg-white p-5 md:grid-cols-[1fr_auto]">
              <div><h3 className="h-sub">Buy the rig together and all of it ships free</h3><p className="mt-1 max-w-[74ch]">A telescope or mount plus {RIG_PARTS - 1} other parts, {usd(RIG_MIN)} or more, with nothing that clashes. You also get {RIG_RETURN_DAYS} days to return any of it.</p></div>
              <Link href="/help#rig-offer" className="btn btn-line">How it works</Link>
            </div>
          </div>
        </section>
      )}

      <section className="night bg-[var(--night-2)] text-white" aria-labelledby="try-h">
        <div className="wrap sec">
          <div className="mb-5"><h2 id="try-h" className="h-sec">See three parts checked against each other</h2><p className="mt-1.5 max-w-[70ch] text-[var(--night-ink)]">Swap the telescope, the mount or the camera and the answer changes. The same check runs on every product page and in your cart.</p></div>
          <FitHero scopes={scopes.map(slim)} mounts={mounts.map(slim)} cameras={cameras.map(slim)} start={start} />
        </div>
      </section>

      {brands.length > 0 && (
        <section className="wrap sec" aria-labelledby="brands-h">
          <div className="mb-5"><h2 id="brands-h" className="h-sec">Shop by brand</h2></div>
          <ul className="brands">
            {brands.map((b) => <li key={b.slug}><Link href={`/brands/${b.slug}`}><BrandLogo slug={b.slug} /></Link></li>)}
            <li><Link href="/brands" className="font-[650]"><span className="flex items-center gap-2">All brands<ArrowRight className="size-4 text-[var(--act)]" strokeWidth={2} aria-hidden /></span></Link></li>
          </ul>
        </section>
      )}

      <section className="night relative isolate overflow-hidden bg-[var(--night)] text-white" aria-labelledby="tools-h">
        <div className="sky-photo"><Photo photo={photo('sky-andromeda')} decorative sizes="100vw" /></div>
        <div className="wrap sec">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div><h2 id="tools-h" className="h-page">Free tools for a better night out</h2><p className="mt-1.5 text-[var(--night-ink)]">No account, and nothing to buy first.</p></div>
            <div className="flex flex-wrap gap-2.5">
              <Link href={`${INTRO_VIDEO.path}#play`} className="btn btn-night"><Play className="size-4" strokeWidth={2} aria-hidden />Watch Sky Explorer in {INTRO_VIDEO.seconds} seconds</Link>
              <Link href="/tools" className="btn !bg-[#f3c36b] !text-[#1c1503]">See all tools</Link>
            </div>
          </div>
          <div className="tools">
            {TOOLS.map((t, k) => (
              <Link key={t.href} href={t.href} className={`tool ${k === 0 ? 'tool-lead' : ''}`}>
                <span className="tool-art"><ToolArt id={t.id} /></span>
                <span className="tool-body"><span className={`tile-t font-[650] ${k === 0 ? 'text-[22px]' : 'text-[18px]'}`}>{t.title}</span><span className="text-[var(--night-ink)]">{t.line}</span><span className="mt-1 inline-flex items-center gap-1.5 font-[600] text-[#f3c36b]">Open it<ArrowRight className="size-4" strokeWidth={2} aria-hidden /></span></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap sec" aria-labelledby="reads-h">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div><h2 id="reads-h" className="h-page">The sky is stranger than the spec sheet</h2><p className="dim mt-1.5">Short, plain-language articles built on published research, with the sources listed.</p></div>
          <Link href="/articles" className="btn btn-line">Read all {getArticles().length} articles</Link>
        </div>
        <div className="posters">{reads.map((a) => <Poster key={a.slug} article={a} />)}</div>
      </section>

      {quotes.length > 0 && (
        <section className="rule" aria-labelledby="reviews-h">
          <div className="wrap sec">
            <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2"><h2 id="reviews-h" className="h-sec">What reviews will look like here</h2><p className="tint-needs rounded-md px-3 py-1.5 small font-[600] text-[var(--warn)]">Sample reviews, written for invented products</p></div>
            <ul className="quotes">
              {quotes.map(({ item, review: r }) => (
                <li key={item.handle} className="flex flex-col">
                  <Stars value={r.rating} size={18} />
                  <h3 className="mt-2.5 text-[17px]">{r.title}</h3>
                  <p className="mt-1.5 flex-1">{r.body}</p>
                  <p className="small dim mt-3">{r.name}, sample</p>
                  <Link href={`/products/${item.handle}`} className="group mt-3 grid grid-cols-[60px_1fr] items-center gap-3 border-t border-[var(--line)] pt-3"><span className="plate aspect-[4/3] rounded"><Drawing item={item} /></span><span className="small font-[600] leading-snug group-hover:underline">{item.title}</span></Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="bg-[var(--wash)]" aria-labelledby="about-h">
        <div className="wrap sec grid items-center gap-x-14 gap-y-6 lg:grid-cols-2">
          <div className="aspect-[16/10] overflow-hidden rounded-[10px]"><Photo photo={photo('rig-city')} decorative sizes="(min-width: 1000px) 50vw, 100vw" /></div>
          <div>
            <h2 id="about-h" className="h-page">Buying a telescope shouldn&apos;t take guesswork</h2>
            <p className="mt-4 max-w-[58ch] text-[16.5px]">Astronomy gear is expensive, the threads look alike, and the figure that matters is often on page nine of a manual. MaxonOptics does that reading for you, shows its numbers, and says so when it doesn&apos;t know.</p>
            {isConceptStore() && <p className="mt-3 max-w-[58ch]">This is a working concept. The brands, products and reviews are invented, and nothing is for sale yet. The fit checks, articles and free tools are real, and you can use them today.</p>}
            <div className="mt-6 flex flex-wrap gap-3"><Link href="/help#about" className="btn btn-act">About MaxonOptics</Link><Link href="/setup-check" className="btn btn-line">Ask us about a setup</Link></div>
          </div>
        </div>
      </section>
    </>
  )
}
