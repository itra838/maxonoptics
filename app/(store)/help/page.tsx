import Link from 'next/link'
import { Crumbs, FitLabel } from '@/components/store/bits'
import { VisitChoice } from '@/components/visits/Notice'
import { countsVisits, isConceptStore } from '@/lib/commerce'
import { usd } from '@/lib/store/item'
import { FREE_OVER, FREIGHT_RATE, OVERSIZE_RATE, PARCEL_RATES } from '@/lib/store/shipping'
import { CONTACT_EMAIL, CONTACT_PHONE, POLICIES, RIG_OFFER, type PolicySection } from '@/lib/store/site'
import { pageMeta } from '@/lib/seo/meta'

export const metadata = pageMeta({ path: '/help', title: 'Help and policies', description: 'Shipping rates, returns, warranty, how fit checks work and how to reach us.' })

const FITS = [
  ['fits', 'Every published figure agrees: weight, thread, sensor coverage or voltage.'],
  ['needs', 'It works once you add the part we name, such as a flattener, spacer or counterweight.'],
  ['unknown', 'The maker does not publish a figure we need. We say which one, and we never guess.'],
  ['no', 'It cannot work, or it is unsafe. The reason is next to it.'],
] as const

const CONTENTS = [['shipping', 'Shipping'], ['rig-offer', 'Complete rig offer'], ['returns', 'Returns'], ['warranty', 'Warranty'], ['payment', 'Payment and tax'], ['fit', 'Fit checks'], ['availability', 'Availability labels'], ['about', 'About and contact'], ['privacy', 'Privacy']]

function Sections({ of }: { of: PolicySection[] }) {
  return of.map((s, k) => (
    <div key={s.title ?? k} className="mt-4 first:mt-2">
      {s.title && <h3 className="h-sub">{s.title}</h3>}
      {s.text?.map((t) => <p key={t} className="prose mt-1.5">{t}</p>)}
      {s.list && <ul className="prose mt-1.5 grid list-disc gap-1.5 pl-5 marker:text-[var(--line-2)]">{s.list.map((t) => <li key={t}>{t}</li>)}</ul>}
    </div>
  ))
}

function Rates() {
  const rows = [...PARCEL_RATES.map((r) => [r.label, usd(r.price), `Free from ${usd(FREE_OVER)}`]), ['One box, 50 to 100 lb', usd(OVERSIZE_RATE), 'Free with a complete rig'], ['One item over 100 lb, freight', usd(FREIGHT_RATE), 'Free with a complete rig']]
  return (
    <div className="scroll-x mt-4"><table className="tbl">
      <caption className="sr">Shipping rates by packed weight</caption>
      <thead><tr><th scope="col">Packed weight</th><th scope="col">Rate</th><th scope="col">When it is free</th></tr></thead>
      <tbody>{rows.map(([a, b, c]) => <tr key={a}><th scope="row" className="!font-[550]">{a}</th><td>{b}</td><td>{c}</td></tr>)}</tbody>
    </table></div>
  )
}

export default function Page() {
  return (
    <div className="wrap pb-16">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Help' }]} />
      <h1 className="h-page">Help and policies</h1>
      {isConceptStore() && <p className="prose dim mt-2">MaxonOptics is a concept store and takes no orders. These are the policies it is designed to run on.</p>}
      <div className="mt-8 grid gap-x-16 gap-y-8 lg:grid-cols-[210px_minmax(0,820px)]">
        <nav aria-label="On this page" className="self-start lg:sticky lg:top-[136px]"><ul className="flex flex-wrap gap-x-5 lg:block">{CONTENTS.map(([id, l]) => <li key={id}><a href={`#${id}`} className="tlink inline-flex min-h-9 items-center">{l}</a></li>)}</ul></nav>
        <div className="grid gap-11">
          {POLICIES.flatMap((p) => [
            <section key={p.id} id={p.id}><h2 className="h-sec">{p.title}</h2>{p.id === 'shipping' ? <><Sections of={p.full.slice(0, 1)} /><Rates /><Sections of={p.full.slice(1)} /></> : <Sections of={p.full} />}</section>,
            ...(p.id === 'shipping' ? [<section key="rig-offer" id="rig-offer"><h2 className="h-sec">Complete rig offer</h2><Sections of={RIG_OFFER} /><p className="mt-4"><Link href="/setups" className="btn btn-line">See complete setups</Link></p></section>] : []),
          ])}
          <section id="fit"><h2 className="h-sec">How fit checks work</h2><p className="prose mt-2">We compare the makers&apos; own numbers. For a mount that means tube weight against rated payload. For a camera it means sensor size against image circle, and thread and spacing against what the flattener asks for.</p>
            <dl className="mt-4">{FITS.map(([f, t]) => <div key={f} className="grid gap-x-5 border-b border-[var(--line)] py-3 sm:grid-cols-[200px_1fr]"><dt><FitLabel fit={f} /></dt><dd>{t}</dd></div>)}</dl></section>
          <section id="availability"><h2 className="h-sec">What availability labels mean</h2>
            <dl className="mt-3">{[['In stock', 'We have it.'], ['On its way to us', 'Ordered from the maker. The expected month is on the product page when we have one.'], ['Built to order', 'The maker starts it after you order.'], ['Pre-order', 'Not released yet. If the price changes before release, you can cancel for free.'], ['Out of stock', 'You can\'t order it now.']].map(([k, t]) => <div key={k} className="grid gap-x-5 border-b border-[var(--line)] py-3 sm:grid-cols-[200px_1fr]"><dt className="font-[600]">{k}</dt><dd>{t}</dd></div>)}</dl></section>
          <section id="about"><h2 className="h-sec">About and contact</h2>
            <p className="prose mt-2">MaxonOptics is built around one idea: you should know a part fits before you pay for it. Astronomy gear is expensive, the threads look alike, and the figure that matters is often on page nine of a manual. So the store does that reading, shows its numbers, and says so when it doesn&apos;t know.</p>
            {isConceptStore() && <p className="prose mt-3">What you see is a working concept. The brands, products, stock and reviews are invented to show how the store behaves. The fit checks, shipping estimates and the free tools are real, and you can use them today.</p>}
            <dl className="mt-4">{[['Email', <a key="e" href={`mailto:${CONTACT_EMAIL}`} className="link">{CONTACT_EMAIL}</a>], ['Phone', <span key="p">{CONTACT_PHONE}{isConceptStore() && <span className="dim"> (sample number, so please email)</span>}</span>], ['Setup questions', <Link key="s" href="/setup-check" className="link">Ask for a setup check</Link>]].map(([k, v]) => <div key={String(k)} className="grid gap-x-5 border-b border-[var(--line)] py-3 sm:grid-cols-[200px_1fr]"><dt className="font-[600]">{k}</dt><dd>{v}</dd></div>)}</dl></section>
          <section id="privacy"><h2 className="h-sec">Privacy</h2>
            <p className="prose mt-2">{countsVisits() ? 'Your' : 'Your cart, your'} saved rig, your comparison list and what you enter in the free tools stay in this browser. When a tool suggests a product, this browser remembers the reason for a day, so the product page can show it. Gear you send between My rig and Sky Explorer also stays on this device. A parts list you share holds only part numbers and quantities, in the link itself. To fetch a forecast, a tool sends the place you chose, but not your name or your notes. Sky Explorer loads its sky viewer and sky photos straight from the Strasbourg astronomy data center (CDS) in France and other observatories that keep the same maps. Some object photos come straight from Wikimedia, which runs Wikipedia. As with any website you open, they see your internet address. They don&apos;t get your name or your notes. Photos you check are measured on your own device and are never sent. The store has no accounts and no ads{countsVisits() ? '.' : ' and no trackers.'} If you email us, we use your message to answer you and for nothing else. Clear this site&apos;s data in your browser to erase everything it has saved.</p>
            {countsVisits() && <>
              <p className="prose mt-3">We count visits, so we know which pages help and which don&apos;t. Shopify, which runs our cart, does the counting. It sees the addresses of the pages you open, what you search for in the store, what you put in the cart, your browser and your rough location, and it keeps a random number in a cookie to tell one visit from the next. Shopify keeps your cart too. A tool can write the gear you picked into its own page address, so that part can be seen as well. Your location, notes and photos are not sent. Where the law asks for your permission first, such as in the EU, nothing is counted until you say yes.</p>
              <VisitChoice />
            </>}</section>
        </div>
      </div>
    </div>
  )
}
