import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Check, ChevronDown, PackageCheck, RotateCcw, ShieldAlert, ShieldCheck, Wrench, X } from 'lucide-react'
import { JsonLd } from '@/components/seo/JsonLd'
import { Crumbs, FitLabel, ProductCard, Stars } from '@/components/store/bits'
import { BuyBox, SetupPicker } from '@/components/store/BuyBox'
import { getItems, slim } from '@/components/store/data'
import { Drawing, drawingNote } from '@/components/store/Drawing'
import { ReviewForm } from '@/components/store/ReviewForm'
import { Fold } from '@/components/store/Fold'
import { ToolReason } from '@/components/store/ToolReason'
import { PlanTonight } from '@/components/store/GearLink'
import { Reviews } from '@/components/store/Reviews'
import { Thumb } from '@/components/articles/Thumb'
import { articlesFor } from '@/lib/articles/content'
import { getCommerce } from '@/lib/commerce'
import { pageMeta } from '@/lib/seo/meta'
import { productLd } from '@/lib/seo/schema'
import { BRANDS } from '@/lib/store/brands'
import { goodFor, GOOD_FOR, similar } from '@/lib/store/browse'
import { slug } from '@/lib/store/facets'
import { keySpecs, readListing } from '@/lib/store/item'
import { getSampleRatings, getSampleReviews, summarize } from '@/lib/store/reviews'
import { completeSetup, fitMatrix, fitSheet, warning, type Line } from '@/lib/store/sheet'
import { rigFillers } from '@/lib/store/advice'
import { shippingFee } from '@/lib/store/shipping'
import { PILLARS, POLICIES } from '@/lib/store/site'

const POLICY_ICON: Record<string, typeof Check> = { returns: RotateCcw, warranty: ShieldCheck }

export async function generateStaticParams() {
  return (await getItems()).map((i) => ({ handle: i.handle }))
}

const load = async (handle: string) => {
  const [product, all] = await Promise.all([getCommerce().getProduct(handle), getItems()])
  const item = all.find((i) => i.handle === handle)
  return product && item ? { product, item, all } : null
}

export async function generateMetadata({ params }: PageProps<'/products/[handle]'>): Promise<Metadata> {
  const { handle } = await params
  const p = await load(handle)
  if (!p) return {}
  const { title, blurb, image, placeholder } = p.item
  return pageMeta({
    path: `/products/${handle}`, title, description: blurb || title, listed: !placeholder,
    ...(image && !image.small && { image: { url: image.url, alt: image.alt } }),
  })
}

function FitColumn({ title, lines, fit, Icon }: { title: string; lines: Line[]; fit: 'fits' | 'needs' | 'no'; Icon: typeof Check }) {
  return (
    <div>
      <h3 className={`h-sub flex items-center gap-2 fit-${fit}`}><Icon className="size-[18px]" strokeWidth={2.25} aria-hidden />{title}</h3>
      {lines.length ? (
        <ul className="mt-2 grid gap-2.5">
          {lines.map((l) => (
            <li key={l.text} className="leading-snug">{l.text}{l.items.length > 0 && <span className="small dim mt-0.5 block">{fit === 'no' ? 'Such as ' : 'For example '}{l.items.map((i, k) => <span key={i.handle}>{k > 0 && ', '}<Link href={`/products/${i.handle}`} className="link">{i.title}</Link></span>)}</span>}</li>
          ))}
        </ul>
      ) : <p className="dim mt-2">{fit === 'needs' ? 'Nothing else. Use it as it comes.' : 'Nothing to report.'}</p>}
    </div>
  )
}

async function ProductPage({ handle }: { handle: string }) {
  const found = await load(handle)
  if (!found) notFound()
  const { product, item, all } = found
  const listing = readListing(product.descriptionHtml)
  const sheet = fitSheet(item, all)
  const matrix = fitMatrix(item, all)
  const picks = completeSetup(item, all)
  // Worked out for the version shown first. The buy box checks it against the version chosen.
  const main = item.variants.find((v) => v.stock.canBuy) ?? item.variants[0]
  const fillers = rigFillers([item], main.price, shippingFee(main.price, main.grams), all)
  const reviews = await getSampleReviews(item)
  const rating = summarize(reviews)
  const warn = warning(item)
  const pillar = PILLARS.find((p) => p.handle === item.pillar)
  const note = drawingNote(item)
  const stand = Boolean(item.image?.small)
  const policies = POLICIES.filter((p) => p.short)
  const reads = articlesFor(handle)
  const finalSale = item.o.final_sale === true
  const uses = goodFor(item)
  const brand = BRANDS.find((b) => b.name === item.vendor)
  const others = similar(item, all)
  const ratings = others.length ? await getSampleRatings() : {}

  return (
    <div className="wrap">
      <JsonLd data={productLd(item, listing)} />
      <Crumbs trail={[{ href: '/', label: 'Home' }, ...(pillar ? [{ href: `/collections/${pillar.handle}`, label: pillar.title }] : []), { label: item.title }]} />
      <div className="pdp">
        <div className="min-w-0 self-start min-[960px]:sticky min-[960px]:top-[124px]">
          <figure>
            <div className="plate aspect-[4/3] rounded-lg"><Drawing item={item} detail /></div>
            {stand ? <figcaption className="small dim mt-2">{item.image?.loose ? `The photo shows similar gear, not this product: ${item.image.alt.charAt(0).toLowerCase()}${item.image.alt.slice(1)}.` : 'Representative photo of this type of product, not this exact model.'} <Link href="/help/photos" className="link">Photo credits</Link></figcaption> : note && <figcaption className="small dim mt-2">{note}</figcaption>}
          </figure>
        </div>
        <div className="min-w-0">
          <h1 className="h-page">{item.title}</h1>
          <p className="small dim mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            {rating && <a href="#reviews" className="tlink inline-flex min-h-6 items-center gap-1.5"><Stars value={rating.average} />{rating.average.toFixed(1)} from {rating.count} sample reviews</a>}
            <span>By {brand ? <Link href={`/brands/${brand.slug}`} className="link">{item.vendor}</Link> : item.vendor}</span>
          </p>
          <p className="prose mt-3 text-[16.5px]">{listing.intro}</p>
          {uses.length > 0 && <div className="mt-4 flex flex-wrap items-center gap-2"><span className="small font-[600]">Good for</span>{GOOD_FOR.filter((g) => uses.includes(g)).map((g) => <Link key={g} href={`/collections/${item.pillar || 'all'}?for=${slug(g)}`} className="pill">{g}</Link>)}</div>}
          {warn && <p className="tint-no mt-4 flex gap-2.5 rounded-md p-3 font-[600] text-[var(--bad)]"><ShieldAlert className="mt-0.5 size-5 shrink-0" strokeWidth={2} aria-hidden />{warn}</p>}
          <ToolReason handle={item.handle} />
          <div className="mt-5">
            <BuyBox item={slim(item)} required={picks.filter((p) => p.need)} fillers={fillers}>
              <div className="grid gap-2 border-t border-[var(--line)] pt-4">
                {policies.filter((p) => !(finalSale && p.id === 'returns')).map((p) => { const Icon = POLICY_ICON[p.id] ?? PackageCheck; return <p key={p.id} className="flex gap-2 small"><Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden /><span><b className="font-[650]">{p.title}.</b> {p.short} <Link href={`/help#${p.id}`} className="link">Details</Link></span></p> })}
                <p className="flex gap-2 small"><PackageCheck className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden /><span><b className="font-[650]">Fit promise.</b> If we say it fits and it doesn&apos;t, we pay the return both ways. <Link href="/help#returns" className="link">Details</Link></span></p>
                {(item.kind === 'scope' || item.kind === 'smart') && <p className="small flex flex-wrap items-center gap-x-1.5"><PlanTonight items={[slim(item)]} label="See what it shows tonight" className="link inline-flex items-center gap-2 font-[600]" /><span className="dim">Free, in Sky Explorer.</span></p>}
                <p className="small">Not sure it&apos;s the right one? <Link href={`/setup-check?product=${item.handle}`} className="link">Ask us</Link> before you order.</p>
              </div>
            </BuyBox>
          </div>
        </div>
      </div>

      <section className={`sec grid gap-x-14 gap-y-9 ${listing.features.length ? 'lg:grid-cols-[1.15fr_0.85fr]' : ''}`} aria-label="About this product">
        {listing.features.length > 0 && <div><h2 className="h-sec">Why you might like it</h2><ul className="mt-3 grid list-disc gap-1.5 pl-5 marker:text-[var(--line-2)]">{listing.features.map((f) => <li key={f}>{f}</li>)}</ul></div>}
        <div>
            <h2 className="h-sec">In the box</h2>
            {listing.box.length ? <ul className="mt-3">{listing.box.map((b) => <li key={b} className="flex gap-2.5 border-b border-[var(--line)] py-2"><Check className="mt-1 size-4 shrink-0 text-[var(--ok)]" strokeWidth={2.25} aria-hidden />{b}</li>)}</ul> : <p className="dim mt-3">The full contents aren&apos;t confirmed for this product. <Link href={`/setup-check?product=${item.handle}`} className="link">Ask us</Link> before you rely on a cable or adapter being included.</p>}
          </div>
      </section>

      {picks.length > 0 && (
        <section className="rule sec grid gap-x-14 gap-y-4 lg:grid-cols-[0.5fr_1fr]" aria-labelledby="setup-h">
          <div><h2 id="setup-h" className="h-sec">Goes well with it</h2><p className="dim mt-2 max-w-[40ch]">{picks.some((p) => p.need) ? 'Every one of these fits. Untick what you already own.' : 'Every one of these fits. Tick what you want to add.'}</p></div>
          <div><SetupPicker picks={picks} own={{ id: main.id, price: main.price, canBuy: main.stock.canBuy }} /></div>
        </section>
      )}

      <section id="reviews" className="rule sec" aria-labelledby="reviews-h">
        <h2 id="reviews-h" className="h-sec mb-5">Owner reviews</h2>
        {reviews.length > 1 ? <Fold label={`Read all ${reviews.length} reviews`} height={640}><Reviews reviews={reviews} title={item.title} placeholder={item.placeholder} /></Fold> : <Reviews reviews={reviews} title={item.title} placeholder={item.placeholder} />}
        <ReviewForm handle={item.handle} title={item.title} />
      </section>

      <section className="rule sec" aria-labelledby="fit-h">
        <h2 id="fit-h" className="h-sec">What it works with</h2>
        <div className="mt-5 grid gap-x-10 gap-y-7 md:grid-cols-3">
          <FitColumn title="Works with" lines={sheet.works} fit="fits" Icon={Check} />
          <FitColumn title="You also need" lines={sheet.requires} fit="needs" Icon={Wrench} />
          <FitColumn title="Doesn't work with" lines={sheet.never} fit="no" Icon={X} />
        </div>
      </section>

      <section className="rule sec grid items-start gap-x-14 gap-y-8 lg:grid-cols-[1.15fr_0.85fr]" aria-labelledby="specs-h">
        <div>
          <h2 id="specs-h" className="h-sec">Specifications</h2>
          <Fold label="Show all specifications" height={keySpecs(item).length + listing.specs.length > 11 ? 380 : 2000}><table className="tbl mt-4"><tbody>
            {keySpecs(item).filter(([k]) => !listing.specs.some((s) => s.label?.toLowerCase() === k.toLowerCase())).map(([k, v]) => <tr key={k}><th scope="row" className="w-[42%] !font-[500] text-[var(--ink-2)]">{k}</th><td className="font-[550]">{v}</td></tr>)}
            {listing.specs.map((s, k) => <tr key={k}><th scope="row" className="w-[42%] !font-[500] text-[var(--ink-2)]">{s.label || 'Note'}</th><td className="font-[550]">{s.value}</td></tr>)}
            {main.sku && <tr><th scope="row" className="!font-[500] text-[var(--ink-2)]">SKU</th><td className="font-[550]">{main.sku}</td></tr>}
          </tbody></table></Fold>
          {!listing.specs.length && <p className="dim mt-3">The maker&apos;s full spec sheet isn&apos;t confirmed yet.</p>}
          {listing.safety && <p className="tint-no mt-4 rounded-md p-3 small text-[var(--bad)]">{listing.safety}</p>}
        </div>
        {stand && note && <figure><div className="plate aspect-[4/3] rounded-lg"><Drawing item={item} detail plain /></div><figcaption className="small dim mt-2">{note}</figcaption></figure>}
      </section>

      {matrix.length > 0 && (
        <section className="pb-10" aria-label="Products we checked it against">
          <details className="facet border-t">
            <summary className="!min-h-[56px] gap-4 !text-[16px]"><span>Check it against a specific product</span><ChevronDown className="size-4" strokeWidth={1.75} aria-hidden /></summary>
            <p className="dim prose mb-3">Worked out from published weights, threads, sensor sizes and spacing. Where a maker doesn&apos;t publish a figure, we say so.</p>
            {matrix.map((g) => (
              <details key={g.kind} className="facet pl-4">
                <summary className="!min-h-[52px] gap-4 !text-[16px]"><span>{g.label}</span><span className="small dim ml-auto font-[500]">{[[g.counts.fits, 'fit'], [g.counts.needs, 'with an extra part'], [g.counts.unknown, 'not confirmed'], [g.counts.no, 'don\'t fit']].filter(([c]) => c).map(([c, l]) => `${c} ${l}`).join(', ')}</span></summary>
                <div className="scroll-x pb-4"><table className="tbl matrix">
                  <thead><tr><th scope="col">Product</th><th scope="col">Verdict</th><th scope="col">Why</th></tr></thead>
                  <tbody>{g.rows.map((r) => <tr key={r.item.handle}><td><Link href={`/products/${r.item.handle}`} className="link">{r.item.title}</Link></td><td className="whitespace-nowrap"><FitLabel fit={r.verdict.fit} /></td><td className="min-w-56">{r.verdict.why}</td></tr>)}</tbody>
                </table></div>
              </details>
            ))}
          </details>
        </section>
      )}

      {others.length > 0 && (
        <section className="rule sec" aria-labelledby="similar-h">
          <h2 id="similar-h" className="h-sec mb-5">You might also like</h2>
          <div className="grid-cards grid-row">{others.map((i) => <ProductCard key={i.handle} item={slim(i)} rating={ratings[i.handle]} />)}</div>
        </section>
      )}

      {reads.length > 0 && (
        <section className="rule sec" aria-labelledby="reads-h">
          <h2 id="reads-h" className="h-sec">Worth reading first</h2>
          <ul className="mt-3 max-w-[78ch]">{reads.map((a, k) => <li key={a.slug} className={`${k > 2 ? 'max-md:hidden ' : ''}flex items-start gap-4 border-b border-[var(--line)] py-3`}><Thumb slug={a.slug} sizes="112px" className="!w-28 shrink-0 rounded" /><div className="min-w-0"><Link href={`/articles/${a.slug}`} className="link font-[600]">{a.title}</Link><p className="small dim mt-0.5">{a.deck}</p></div></li>)}</ul>
        </section>
      )}
    </div>
  )
}

/** The shell shows at once on a click; a direct visit gets the finished page. */
export default function Page({ params }: PageProps<'/products/[handle]'>) {
  return <Suspense fallback={<div className="min-h-dvh" />}>{params.then(({ handle }) => <ProductPage handle={handle} />)}</Suspense>
}
