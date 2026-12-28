// Everything on the site that isn't a product or an article: tools, setups, pages and policies. The store's search
// shows these beside the products, so "return policy" or "sky map" finds an answer too.
import { FREE_OVER, RETURN_DAYS, RIG_RETURN_DAYS } from './shipping'
import { usd } from './item'
import { TOOLS, type ToolId } from './site'
import type { Setup } from './setups'

export interface SiteHit { href: string; title: string; text: string; kind: 'Free tool' | 'Complete setup' | 'Help' }
interface Entry extends SiteHit { words: string }

/** Words people use for a tool that its title doesn't have. */
const TOOL_WORDS: Record<ToolId, string> = {
  sky: 'sky map star chart planetarium planner tonight what is up moon phase rise set framing field of view simulator satellites iss comet comets asteroid meteor weather clouds polar alignment dark sky bortle light pollution',
  backfocus: 'back focus spacing spacer flattener sensor distance 55 mm extension tube adapter train threads',
  power: 'battery power bank powerbank watt hours amp hours mah wh cold winter 12 volt runtime charging power station',
  weather: 'cloud forecast clear sky seeing astrospheric scorecard accuracy',
  photo: 'photo picture image check analyze stars soft blurry trailing tilt collimation bahtinov focus fits histogram',
}
const PAGES: Entry[] = [
  { href: '/help#shipping', title: 'Shipping', text: `Free from ${usd(FREE_OVER)} in the 48 contiguous states. Rates for large items.`, kind: 'Help', words: 'shipping delivery freight postage ship cost free arrive tracking alaska hawaii international damaged late dates' },
  { href: '/help#shipping', title: 'Where is my order?', text: 'We email a tracking link when it leaves. Write to us if you can\'t find it.', kind: 'Help', words: 'track tracking order orders status where package parcel late arrive' },
  { href: '/help#returns', title: 'Returns', text: `${RETURN_DAYS} days, opened or not, with no restocking fee.`, kind: 'Help', words: 'return returns return policy refund refunds money back exchange send back cancel cancellation restocking' },
  { href: '/help#warranty', title: 'Warranty', text: 'Two years against defects, from us.', kind: 'Help', words: 'warranty guarantee repair broken defect faulty replacement claim' },
  { href: '/help#payment', title: 'Payment and sales tax', text: 'How you will be able to pay, and how tax works.', kind: 'Help', words: 'payment pay card credit paypal apple google installments financing monthly tax price match' },
  { href: '/help#rig-offer', title: 'The complete rig offer', text: `Buy the parts together: free shipping on all of it and ${RIG_RETURN_DAYS} days to return.`, kind: 'Help', words: 'complete rig offer bundle coupon promo code' },
  { href: '/help#fit', title: 'How fit checks work', text: 'What we compare, and what we do when a figure is missing.', kind: 'Help', words: 'fit check compatibility compatible works with' },
  { href: '/help#privacy', title: 'Privacy', text: 'What stays in your browser, and what doesn\'t.', kind: 'Help', words: 'privacy cookies count visits data tracking account login sign in' },
  { href: '/help#about', title: 'About and contact', text: 'Who we are and how to reach us.', kind: 'Help', words: 'about contact email phone address support customer service help who are you' },
  { href: '/choose', title: 'Help me choose', text: 'Four questions, then two or three answers with the reasons.', kind: 'Help', words: 'choose which telescope recommend recommendation quiz guide first best telescope buying guide gift present beginner advice' },
  { href: '/setup-check', title: 'Ask for a setup check', text: 'List what you own and ask whether a part fits.', kind: 'Help', words: 'setup check ask question expert advice help' },
  { href: '/rig', title: 'My rig', text: 'Save your gear, and every product says whether it fits.', kind: 'Help', words: 'my rig my gear saved wishlist favorites list equipment' },
  { href: '/schools-and-clubs', title: 'Schools, clubs and businesses', text: 'Ready kits, and totals you can print.', kind: 'Help', words: 'school schools teacher classroom education educational discount library club outreach business hotel bulk order group quote invoice purchase order' },
  { href: '/sale', title: 'Sale', text: 'Everything with a reduced price.', kind: 'Help', words: 'sale sales deals deal discount reduced clearance offers black friday cheap' },
  { href: '/sale', title: 'We sell new gear only', text: 'No used or open-box products. These are the ones with a reduced price.', kind: 'Help', words: 'used second hand secondhand refurbished renewed open box pre owned preowned' },
  { href: '/setups', title: 'Complete setups', text: 'Telescope, mount, camera and every small part, checked together.', kind: 'Complete setup', words: 'complete setup setups kit kits package bundle rig starter' },
]

const FILLER = new Set(['a', 'an', 'and', 'the', 'for', 'of', 'to', 'with', 'my', 'your', 'do', 'you', 'how', 'is', 'i', 'can', 'what', 'policy'])
export const siteWords = (q: string) => q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !FILLER.has(w))

export function searchSite(q: string, setups: Pick<Setup, 'slug' | 'name' | 'goal' | 'story'>[] = [], max = 5): SiteHit[] {
  const words = siteWords(q)
  if (!words.length || (words.length === 1 && words[0].length < 3)) return []
  const all: Entry[] = [
    ...TOOLS.map((t): Entry => ({ href: t.href, title: t.title, text: t.line, kind: 'Free tool', words: TOOL_WORDS[t.id] })),
    ...PAGES,
    ...setups.map((s): Entry => ({ href: `/setups/${s.slug}`, title: s.goal, text: s.name, kind: 'Complete setup', words: `${s.name} setup rig` })),
  ]
  return all.flatMap((e) => {
    const title = siteWords(`${e.title} ${e.kind === 'Complete setup' ? '' : e.kind}`), more = siteWords(e.words)
    let score = 0
    for (const w of words) {
      const near = (t: string) => t === w || (w.length > 3 && t.startsWith(w)) || (w.length > 4 && w === `${t}s`)
      if (title.some(near)) score += 4
      else if (more.some(near)) score += 2
      else return []
    }
    return [{ e, score }]
  }).sort((a, b) => b.score - a.score).slice(0, max).map(({ e: { words: _, ...hit } }) => hit)
}
