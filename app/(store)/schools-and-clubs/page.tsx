import Link from 'next/link'
import { ClipboardList, PackageCheck, ShieldCheck, Sun } from 'lucide-react'
import { Crumbs } from '@/components/store/bits'
import { getItems, slim } from '@/components/store/data'
import { Kits } from '@/components/store/Kits'
import { pageMeta } from '@/lib/seo/meta'
import { buildKits } from '@/lib/store/groups'
import { CONTACT_EMAIL } from '@/lib/store/site'
import { RETURN_DAYS } from '@/lib/store/shipping'

export const metadata = pageMeta({ path: '/schools-and-clubs', title: 'Telescopes for schools, clubs and businesses', description: 'Ready kits for classrooms, libraries, astronomy clubs and hotels, with a total you can print for whoever approves the purchase.' })

const POINTS = [
  { icon: ClipboardList, title: 'A total you can hand in', text: 'Every kit, cart and setup turns into a dated list with part numbers, quantities and shipping. Print it, or send the link to whoever signs.' },
  { icon: Sun, title: 'Safe for groups', text: 'Anything that points at the Sun here says what it is safe on. The solar gear in these kits has its filters built in.' },
  { icon: ShieldCheck, title: 'Covered for two years', text: `By us, on everything, with ${RETURN_DAYS} days to return what doesn't suit you.` },
  { icon: PackageCheck, title: 'Checked to work together', text: 'No missing adapters. If we say it fits and it doesn\'t, we pay the return both ways.' },
]
const mail = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Group order')}&body=${encodeURIComponent('School, club or business:\nHow many people will use it:\nWhat you want them to see:\nBudget, if there is one:\nNeeded by:\n')}`

export default async function Page() {
  const kits = buildKits((await getItems()).map(slim))
  return (
    <div className="wrap pb-16">
      <Crumbs trail={[{ href: '/', label: 'Home' }, { label: 'Schools, clubs and businesses' }]} />
      <h1 className="h-page">Schools, clubs and businesses</h1>
      <p className="dim prose mb-7 mt-1">Buying for a class, a library, a club or your guests? Start with a ready kit, choose how many, and print the total for whoever approves it.</p>
      {kits.length > 0 && <section aria-label="Ready kits"><Kits kits={kits} /></section>}
      <section className="sec" aria-labelledby="why-h">
        <h2 id="why-h" className="h-sec">What helps when you buy for a group</h2>
        <ul className="mt-5 grid gap-x-10 gap-y-6 sm:grid-cols-2">{POINTS.map(({ icon: Icon, title, text }) => <li key={title} className="flex gap-3"><Icon className="mt-0.5 size-6 shrink-0 text-[var(--act)]" strokeWidth={1.5} aria-hidden /><div><h3 className="h-sub">{title}</h3><p className="mt-1 max-w-[56ch]">{text}</p></div></li>)}</ul>
      </section>
      <section className="grid items-center gap-x-10 gap-y-4 rounded-lg bg-[var(--wash)] p-5 sm:p-7 md:grid-cols-[1fr_auto]" aria-labelledby="ask-h">
        <div><h2 id="ask-h" className="h-sec">Need something else?</h2><p className="prose mt-1.5">Tell us how many people, what they should see and what you can spend. We reply with a list you can print. To make your own, start from <Link href="/setups" className="link">a complete setup</Link> or your cart, and press &ldquo;Share or print this list&rdquo;.</p></div>
        <a href={mail} className="btn btn-act">Email us about a group order</a>
      </section>
      <section className="sec !pb-0" aria-labelledby="free-h">
        <h2 id="free-h" className="h-sec">Free for your lessons and evenings</h2>
        <p className="prose mt-2"><Link href="/tools/sky-planner" className="link">Sky Explorer</Link> shows what is up from your own place on any night and prints a plan for the evening. It needs no accounts, so students can use it on any device. The <Link href="/articles" className="link">articles</Link> are free to read in class, with their sources listed.</p>
      </section>
    </div>
  )
}
