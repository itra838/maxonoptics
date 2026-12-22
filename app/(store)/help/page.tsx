import type { Metadata } from 'next'
import Link from 'next/link'
import { Crumbs, FitLabel, OwnerNote } from '@/components/store/bits'
import { POLICIES } from '@/lib/store/site'

export const metadata: Metadata = { title: 'Help and policies', description: 'How fit checks work, what our availability labels mean, and store policies.', alternates: { canonical: '/help' } }

const FITS = [
  ['fits', 'Every published figure agrees: weight, thread, sensor coverage or voltage.'],
  ['needs', 'It works once you add the part we name, such as a flattener, spacer or counterweight.'],
  ['unknown', 'The maker does not publish a figure we need. We say which one, and we never guess.'],
  ['no', 'It cannot work, or it is unsafe. The reason is next to it.'],
] as const

export default function Page() {
  return (
    <div className="wrap pb-16">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Help' }]} />
      <h1 className="h-page mb-8">Help and policies</h1>
      <div className="grid max-w-[820px] gap-11">
        <section id="fit"><h2 className="h-sec">How fit checks work</h2><p className="prose mt-2">We compare the makers&apos; own numbers. For a mount that means tube weight against rated payload. For a camera it means sensor size against image circle, and thread and spacing against what the flattener asks for.</p>
          <dl className="mt-4">{FITS.map(([f, t]) => <div key={f} className="grid gap-x-5 border-b border-[var(--line)] py-3 sm:grid-cols-[200px_1fr]"><dt><FitLabel fit={f} /></dt><dd>{t}</dd></div>)}</dl></section>
        <section id="availability"><h2 className="h-sec">What availability labels mean</h2>
          <dl className="mt-3">{[['In stock', 'We have it.'], ['On its way to us', 'Ordered from the maker. The expected month is on the product page when we have one.'], ['Built to order', 'The maker starts it after you order.'], ['Pre-order', 'Not released yet. The price may change before release.'], ['Out of stock', 'You can\'t order it now.']].map(([k, t]) => <div key={k} className="grid gap-x-5 border-b border-[var(--line)] py-3 sm:grid-cols-[200px_1fr]"><dt className="font-[600]">{k}</dt><dd>{t}</dd></div>)}</dl></section>
        {POLICIES.map((p) => (
          <section key={p.id} id={p.id}><h2 className="h-sec">{p.title}</h2>
            {p.full ? p.full.map((t) => <p key={t} className="prose mt-2">{t}</p>) : <><p className="prose dim mt-2">We&apos;re finalizing this policy and will publish it before we take orders.</p><div className="mt-3"><OwnerNote>Needed from you: {p.ask}</OwnerNote></div></>}
          </section>
        ))}
        <p>Something else? <Link href="/setup-check" className="link">Ask for a setup check</Link>.</p>
      </div>
    </div>
  )
}
