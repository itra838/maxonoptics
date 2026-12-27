import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { AddAll, LoadRig } from '@/components/store/actions'
import { Crumbs, FitLabel } from '@/components/store/bits'
import { getItems } from '@/components/store/data'
import { Drawing } from '@/components/store/Drawing'
import { Photo } from '@/components/store/Photo'
import { PromiseLines } from '@/components/store/Promise'
import { SetupParts } from '@/components/store/SetupParts'
import { SpacingTrain } from '@/components/store/SpacingTrain'
import { pageMeta } from '@/lib/seo/meta'
import { usd } from '@/lib/store/item'
import { photo, SETUP_PHOTO } from '@/lib/store/photos'
import { buildSetups } from '@/lib/store/setups'

const setups = async () => buildSetups(await getItems())

export async function generateStaticParams() {
  return (await setups()).map((s) => ({ slug: s.slug }))
}

export async function generateMetadata({ params }: PageProps<'/setups/[slug]'>): Promise<Metadata> {
  const { slug } = await params
  const s = (await setups()).find((x) => x.slug === slug)
  if (!s) return {}
  return pageMeta({ path: `/setups/${slug}`, title: s.goal, description: s.story, listed: !s.parts.some((p) => p.item.placeholder) })
}

async function SetupPage({ slug }: { slug: string }) {
  const s = (await setups()).find((x) => x.slug === slug)
  if (!s) notFound()
  const items = s.parts.map((p) => p.item)
  const ids = s.parts.filter((p) => p.variant.stock.canBuy).map((p) => p.variant.id)
  return (
    <div className="wrap pb-16">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { href: '/setups', label: 'Complete setups' }, { label: s.name }]} />
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[1fr_1fr]">
        <div>
          <h1 className="h-page">{s.goal}</h1>
          <p className="prose mt-3 text-[16.5px]">{s.story}</p>
          <p className="mt-6 text-[30px] font-[700] leading-none tracking-tight">{usd(s.total)}</p>
          <p className="dim mt-2">{s.parts.length} parts that work together. It all ships free. <Link href="/help#rig-offer" className="link">How the offer works</Link></p>
          <div className="mt-5 flex flex-wrap items-center gap-3"><AddAll ids={ids} label={`Add all ${ids.length} parts to cart`} /><a href="#parts-h" className="btn btn-line">See what&apos;s in it</a></div>
          <div className="mt-4"><PromiseLines rig finalSale={items.some((i) => i.o.final_sale) ? 'some' : 'none'} /></div>
          <p className="small dim mt-3">Already own some of it? Untick those parts in the list below.</p>
        </div>
        {SETUP_PHOTO[slug] ? (
          <figure className="self-start"><div className="plate aspect-[4/3] rounded-lg"><Photo photo={photo(SETUP_PHOTO[slug])} eager sizes="(min-width: 1024px) 48vw, 100vw" /></div><figcaption className="small dim mt-2">A rig of this type. The parts we list are below. <Link href="/help/photos" className="link">Photo credits</Link></figcaption></figure>
        ) : <div className="plate aspect-[4/3] self-start rounded-lg"><Drawing item={items[0]} camera={items.find((i) => i.kind === 'camera')} detail /></div>}
      </div>
      <section className="mt-10" aria-labelledby="parts-h">
        <h2 id="parts-h" className="h-sec">What&apos;s in it</h2>
        <div className="mt-3"><SetupParts parts={s.parts.map((p) => ({ role: p.role, handle: p.item.handle, title: p.item.title, variant: p.variant, item: { ...p.item, blurb: '' } }))} /></div>
        <div className="mt-4 flex flex-wrap items-center gap-3"><LoadRig handles={items.map((i) => i.handle)} /><Link href="/setup-check" className="link inline-flex min-h-11 items-center">Want to change something? Ask us</Link></div>
      </section>
      <section className="mt-12" aria-labelledby="why-h">
        <h2 id="why-h" className="h-sec">Why these work together</h2>
        <dl className="mt-3 border-t border-[var(--line)]">
          {s.facts.map((f) => <div key={f.label} className="grid gap-x-6 border-b border-[var(--line)] py-3 sm:grid-cols-[260px_1fr]"><dt><FitLabel fit={f.fit}>{f.label}: {f.value}</FitLabel></dt><dd className="prose">{f.why}</dd></div>)}
        </dl>
      </section>
      {s.spacing?.target != null && <section className="mt-10" aria-labelledby="train-h"><h2 id="train-h" className="h-sec mb-4">From flattener to sensor</h2><SpacingTrain spacing={s.spacing} /></section>}
    </div>
  )
}

/** The shell shows at once on a click; a direct visit gets the finished page. */
export default function Page({ params }: PageProps<'/setups/[slug]'>) {
  return <Suspense fallback={<div className="min-h-dvh" />}>{params.then(({ slug }) => <SetupPage slug={slug} />)}</Suspense>
}
