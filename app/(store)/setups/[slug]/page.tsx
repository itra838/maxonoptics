import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { LoadRig } from '@/components/store/actions'
import { Crumbs, FitLabel } from '@/components/store/bits'
import { getItems } from '@/components/store/data'
import { Drawing } from '@/components/store/Drawing'
import { Photo } from '@/components/store/Photo'
import { SetupParts } from '@/components/store/SetupParts'
import { SpacingTrain } from '@/components/store/SpacingTrain'
import { RIG_RETURN_DAYS } from '@/lib/store/shipping'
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
  return { title: s.goal, description: s.story, alternates: { canonical: `/setups/${slug}` }, ...(s.parts.some((p) => p.item.placeholder) && { robots: { index: false } }) }
}

async function SetupPage({ slug }: { slug: string }) {
  const s = (await setups()).find((x) => x.slug === slug)
  if (!s) notFound()
  const items = s.parts.map((p) => p.item)
  return (
    <div className="wrap pb-16">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { href: '/setups', label: 'Complete setups' }, { label: s.name }]} />
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[1fr_1fr]">
        <div>
          <h1 className="h-page">{s.goal}</h1>
          <p className="prose mt-3 text-[16.5px]">{s.story}</p>
          <h2 className="h-sub mt-7">Why these work together</h2>
          <dl className="mt-2">
            {s.facts.map((f) => <div key={f.label} className="grid gap-x-4 border-b border-[var(--line)] py-2.5 sm:grid-cols-[210px_1fr]"><dt><FitLabel fit={f.fit}>{f.label}: {f.value}</FitLabel></dt><dd className="small">{f.why}</dd></div>)}
          </dl>
        </div>
        {SETUP_PHOTO[slug] ? (
          <figure className="self-start"><div className="plate aspect-[4/3] rounded-lg"><Photo photo={photo(SETUP_PHOTO[slug])} eager sizes="(min-width: 1024px) 48vw, 100vw" /></div><figcaption className="small dim mt-2">A rig of this type. The parts we list are below. <Link href="/help/photos" className="link">Photo credits</Link></figcaption></figure>
        ) : <div className="plate aspect-[4/3] self-start rounded-lg"><Drawing item={items[0]} camera={items.find((i) => i.kind === 'camera')} detail /></div>}
      </div>
      {s.spacing?.target != null && <section className="mt-10" aria-labelledby="train-h"><h2 id="train-h" className="h-sec mb-4">From flattener to sensor</h2><SpacingTrain spacing={s.spacing} /></section>}
      <section className="mt-10" aria-labelledby="parts-h">
        <h2 id="parts-h" className="h-sec">Parts list</h2>
        <p className="dim mb-2 mt-1">Bought together, everything here ships free and you have {RIG_RETURN_DAYS} days to return it. <Link href="/help#rig-offer" className="link">How the offer works</Link></p>
        <SetupParts parts={s.parts.map((p) => ({ role: p.role, handle: p.item.handle, title: p.item.title, variant: p.variant, item: { ...p.item, blurb: '' } }))} />
        <div className="mt-4 flex flex-wrap items-center gap-3"><LoadRig handles={items.map((i) => i.handle)} /><Link href="/setup-check" className="link inline-flex min-h-11 items-center">Own some of this already? Ask for a setup check</Link></div>
      </section>
    </div>
  )
}

/** The shell shows at once on a click; a direct visit gets the finished page. */
export default function Page({ params }: PageProps<'/setups/[slug]'>) {
  return <Suspense fallback={<div className="min-h-dvh" />}>{params.then(({ slug }) => <SetupPage slug={slug} />)}</Suspense>
}
