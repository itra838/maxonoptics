// Store-wide copy and settings that are not product data.
import { usd } from './item'
import { FREE_OVER, FREIGHT_RATE, OVERSIZE_RATE, RETURN_DAYS, RIG_MIN, RIG_PARTS, RIG_RETURN_DAYS } from './shipping'

export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? 'arti@maxonoptics.com'
/** A made-up number from the range reserved for fiction. Shown as text, never as a call link. */
export const CONTACT_PHONE = '(555) 555-0142'

/** A price that falls this soon after delivery is refunded down to the new one. */
export const PRICE_DROP_DAYS = 14

export interface PolicySection { title?: string; text?: string[]; list?: string[] }
/** `short` shows at the buy box, `full` on the help page. */
export interface Policy { id: string; title: string; short: string | null; full: PolicySection[] }

export const POLICIES: Policy[] = [
  {
    id: 'shipping', title: 'Shipping', short: null, // the buy box works out its own line from the weight
    full: [
      { text: [`Orders of ${usd(FREE_OVER)} or more ship free in the 48 contiguous states, in any number of boxes up to 50 lb each. Below that, one flat rate covers the whole order, by total packed weight.`] },
      { title: 'Large and heavy items', text: [`A box from 50 to 100 lb ships for ${usd(OVERSIZE_RATE)}. Anything over 100 lb travels by freight for ${usd(FREIGHT_RATE)}, delivered to the curb with a lift gate and an appointment. Both are free as part of a complete rig.`] },
      { title: 'When it leaves', list: ['In-stock orders placed before 1 pm Eastern on a weekday leave the same day. Others leave the next business day.', 'Ground takes 1 to 5 business days. Freight takes 5 to 10. Product pages and the cart turn that into dates, and skip weekends and carrier holidays.', `We email you a tracking link when the order leaves. If you can't find it, write to ${CONTACT_EMAIL} with your order number.`, 'Orders over $500 need a signature.', 'An order with a part we are waiting for ships in stages at no extra cost, so the rest is not held up.'] },
      { title: 'If something is late', text: ['When a shipping date slips, we email you the new one. You can accept it or cancel for a full refund. If we cannot reach you, we cancel and refund.'] },
      { title: 'Batteries, Alaska, Hawaii and abroad', text: ['Lithium batteries over 100 Wh ship by ground only, within the 48 contiguous states. For Alaska, Hawaii and US territories, email us for a quote before you order. We do not ship outside the US.'] },
      { title: 'Damaged on arrival', text: ['Keep the box and send photos within 7 days. We send a replacement, or a refund if we have none, and we deal with the carrier.'] },
    ],
  },
  {
    id: 'returns', title: 'Returns', short: `${RETURN_DAYS} days to return it, opened or not, with no restocking fee. ${RIG_RETURN_DAYS} days on a complete rig.`,
    full: [
      { text: [`You have ${RETURN_DAYS} days from delivery to return an item for a full refund, and ${RIG_RETURN_DAYS} days if it was part of a complete rig. Take it outside and use it. Telescopes are hard to judge from a living room, and cloud should not use up your return window.`] },
      { title: 'The fit promise', text: ['If our fit check said "Fits" and the parts do not work together, that is our mistake. We pay shipping both ways, and we find you the part that does fit or refund you in full, for as long as you would have had to return it.'] },
      { title: 'What we need back', list: ['The item in like-new condition, with everything that came in the box.', 'The original packaging. It is shaped to protect the optics on the way back.', 'If a part is missing or damaged, we deduct what it costs to replace and tell you the amount first.'] },
      { title: 'How to return something', list: [`Email ${CONTACT_EMAIL} with your order number and what went wrong, if anything did.`, 'We reply with a return number and a prepaid label within one business day.', 'We refund your original payment within 5 business days of receiving it.'] },
      { title: 'Who pays the return shipping', text: ['We do if the item is faulty, wrong, damaged or failed our fit check. If you changed your mind, we take the label cost off your refund, at the same rates as outbound shipping.'] },
      { title: 'What cannot come back', text: ['Items marked Final Sale: solar film, eclipse viewers and opened cleaning supplies. We cannot confirm that a used solar filter is still safe for the next person. Faulty ones are still covered by the warranty. Built-to-order items can be canceled until work starts and returned under the normal rules after delivery.'] },
    ],
  },
  {
    id: 'warranty', title: 'Warranty', short: 'Covered against defects for two years, by us.',
    full: [
      { title: 'MaxonOptics two-year limited warranty', text: ['We cover every product we sell against defects in materials and workmanship for two years from delivery. It covers the original buyer, and anyone they give or sell the item to in that time, with proof of purchase. You deal with us, not with the maker.'] },
      { title: 'What we do', text: ['We repair the item. If that is not possible within 30 days, we replace it with the same or a better model. If we cannot replace it, we refund what you paid. We pay shipping both ways within the 48 contiguous states.'] },
      { title: 'What it covers, for example', list: ['A mount that stops tracking or slips under a load within its rating.', 'A camera with a dead sensor, a failed cooler or a faulty port.', 'Optics that arrive pinched, delaminated or with failing coatings.', 'A battery that drops below 70% of its rated capacity in the first year.'] },
      { title: 'What it does not cover', list: ['Drops, water, sand, corrosion, or power from a supply of the wrong voltage.', 'Normal wear, such as scuffed paint, dust and collimation that drifts in transport.', 'Changes to the optics, the electronics or the firmware by anyone but us. Cleaning, collimating and adding accessories are fine.', 'Damage from pointing equipment at the Sun without the correct filter.'] },
      { title: 'How to claim', text: [`Email ${CONTACT_EMAIL} with your order number, a description, and a photo or test image. We reply within one business day. Most setup problems are solved in that exchange, before anything is shipped.`] },
      { title: 'Your rights', text: ['Implied warranties last as long as this one, and we do not cover indirect losses such as travel or lost imaging time. Some states do not allow limits on how long an implied warranty lasts, or on incidental or consequential damages, so these limits may not apply to you. This warranty gives you specific legal rights, and you may also have other rights which vary from state to state.', 'If the maker includes its own warranty, it is in the box and comes on top of ours.'] },
    ],
  },
  {
    id: 'payment', title: 'Payment and sales tax', short: null,
    full: [
      { text: ['The plan is to take major credit cards, Apple Pay, Google Pay and monthly payments, with the lender\'s rate and total shown before you agree. We charge your card when the order ships, not before. Pre-orders are charged when they are ready to leave.'] },
      { text: [`Sales tax depends on your address and is added at checkout. If a price drops within ${PRICE_DROP_DAYS} days of delivery, email us and we refund the difference.`] },
    ],
  },
]

/** The complete rig offer, step by step. Its rules live in shipping.ts. */
export const RIG_OFFER: PolicySection[] = [
  { text: ['Most returns happen because one part was bought alone and did not suit the rest. So we reward buying the parts that belong together.'] },
  { title: 'How to get it', list: ['Put a telescope or mount in your cart.', `Add at least ${RIG_PARTS - 1} other different products, for ${usd(RIG_MIN)} or more in total.`, 'Clear any clash the cart points out.'] },
  { title: 'What you get', list: ['Free shipping on everything, including oversize boxes and freight.', `${RIG_RETURN_DAYS} days to return any part instead of ${RETURN_DAYS}.`] },
  { text: ['It applies by itself, with no code. Every complete setup already qualifies. If you return part of a rig, you keep the free shipping on the rest.'] },
]

/** The return promise, in the words used wherever something can be bought. */
export const PROMISE = {
  title: `Take it outside for ${RETURN_DAYS} days. If it isn't right, send it back.`,
  opened: 'Opened is fine, and there is no restocking fee.',
  short: `Try it outside for ${RETURN_DAYS} days. Opened is fine, with no restocking fee.`,
  rig: `Try it all outside for ${RIG_RETURN_DAYS} days. Opened is fine, with no restocking fee.`,
  warranty: 'Two-year warranty from us, not the maker.',
}

/** Where setup checks and reviews are sent. Without one, the setup check opens the shopper's email app. */
export const SETUP_CHECK_ENDPOINT = process.env.NEXT_PUBLIC_SETUP_CHECK_ENDPOINT ?? ''
export const REVIEW_ENDPOINT = process.env.NEXT_PUBLIC_REVIEW_ENDPOINT ?? ''

export const PILLARS = [
  { handle: 'telescopes', title: 'Telescopes', line: 'Tubes, Dobsonians and smart telescopes' },
  { handle: 'mounts', title: 'Mounts', line: 'Rated by what they really carry' },
  { handle: 'astrophotography', title: 'Astrophotography', line: 'Cameras, guiding and flat fields' },
  { handle: 'solar', title: 'Solar', line: 'Safe ways to look at the Sun' },
  { handle: 'accessories', title: 'Accessories', line: 'Filters, adapters, eyepieces and power' },
] as const

export interface MenuLink { label: string; params: string }
/** Mega-menu links are filters, so they can never point at an empty or made-up page. Empty ones are dropped. */
export interface MenuGroup { title: string; links: MenuLink[]; /** For shoppers who know the number they need: one compact row under the rest */ expert?: boolean }
export const MENU: Record<string, MenuGroup[]> = {
  telescopes: [
    { title: 'Who is it for?', links: [
      { label: 'Beginners', params: 'for=beginners' }, { label: 'Kids and families', params: 'for=kids-and-families' }, { label: 'Travelers', params: 'for=travel' }, { label: 'Photographers', params: 'for=photography' },
    ] },
    { title: 'What do you want to see?', links: [
      { label: 'The Moon and planets', params: 'for=moon-and-planets' }, { label: 'Galaxies and nebulae', params: 'for=galaxies-and-nebulae' }, { label: 'Pictures on your phone', params: 'design=smart-telescope' },
    ] },
    { title: 'What do you want to spend?', links: [
      { label: 'Under $300', params: 'price=under-100&price=100-to-299' }, { label: '$300 to $749', params: 'price=300-to-749' }, { label: '$750 to $1,499', params: 'price=750-to-1-499' }, { label: '$1,500 and up', params: 'price=1-500-to-2-999&price=3-000-and-up' },
    ] },
    { title: 'By design', expert: true, links: [
      { label: 'Flat-field refractors', params: 'design=flat-field-refractor' }, { label: 'Refractors', params: 'design=refractor' }, { label: 'Dobsonians', params: 'design=dobsonian' },
      { label: 'Newtonians', params: 'design=newtonian' }, { label: 'Schmidt-Cassegrains', params: 'design=schmidt-cassegrain' }, { label: 'Maksutovs', params: 'design=maksutov' }, { label: 'Smart telescopes', params: 'design=smart-telescope' },
    ] },
    { title: 'By aperture', expert: true, links: [
      { label: 'Under 60 mm', params: 'aperture=under-60-mm' }, { label: '60 to 80 mm', params: 'aperture=60-to-80-mm' }, { label: '81 to 110 mm', params: 'aperture=81-to-110-mm' }, { label: '111 to 160 mm', params: 'aperture=111-to-160-mm' }, { label: 'Over 160 mm', params: 'aperture=over-160-mm' },
    ] },
    { title: 'By weight', expert: true, links: [
      { label: 'Tubes up to 5 lb', params: 'weight=up-to-5-lb' }, { label: 'Tubes from 5 to 10 lb', params: 'weight=5-to-10-lb' }, { label: 'Tubes from 10 to 20 lb', params: 'weight=10-to-20-lb' },
    ] },
  ],
  mounts: [
    { title: 'By payload', links: [
      { label: 'Up to 11 lb', params: 'carries=up-to-11-lb' }, { label: '12 to 22 lb', params: 'carries=12-to-22-lb' }, { label: '23 to 44 lb', params: 'carries=23-to-44-lb' }, { label: 'Over 44 lb', params: 'carries=over-44-lb' },
    ] },
    { title: 'By drive', links: [
      { label: 'Strain wave', params: 'drive=strain-wave' }, { label: 'Equatorial GoTo', params: 'drive=equatorial-goto' }, { label: 'Star trackers', params: 'drive=star-tracker' }, { label: 'Alt-az GoTo', params: 'drive=alt-az-goto' }, { label: 'Manual', params: 'drive=manual' },
    ] },
    { title: 'By setup', links: [
      { label: 'No counterweight needed', params: 'balance=works-without-one' }, { label: 'Takes Losmandy plates', params: 'saddle=losmandy' }, { label: 'Tripods', params: 'category=tripods' },
    ] },
  ],
  astrophotography: [
    { title: 'Cameras', links: [
      { label: 'Cooled color', params: 'cooling=cooled&color=color' }, { label: 'Cooled mono', params: 'cooling=cooled&color=mono' }, { label: 'Planetary and lunar', params: 'cooling=uncooled' }, { label: 'APS-C sensors', params: 'sensor=aps-c' }, { label: 'Full-frame sensors', params: 'sensor=full-frame' },
    ] },
    { title: 'Between scope and camera', links: [
      { label: 'Flatteners and reducers', params: 'category=flatteners-and-reducers' }, { label: 'Filter wheels', params: 'category=filter-wheels' }, { label: 'Off-axis guiders', params: 'category=off-axis-guiders' },
    ] },
    { title: 'Control and guiding', links: [
      { label: 'Controllers', params: 'category=controllers' }, { label: 'Guide cameras', params: 'category=guide-cameras' }, { label: 'Guide scopes', params: 'category=guide-scopes' },
    ] },
  ],
  solar: [
    { title: 'By category', links: [
      { label: 'Solar telescopes', params: 'category=solar-telescopes' }, { label: 'Solar wedges', params: 'category=solar-wedges' }, { label: 'Front solar filters', params: 'category=front-solar-filters' },
    ] },
    { title: 'By what it is safe on', links: [
      { label: 'Refractors only', params: 'safe=refractors-only' }, { label: 'Any telescope, over the front', params: 'safe=all-apertures-front-mount' },
    ] },
  ],
  accessories: [
    { title: 'Filters', links: [
      { label: 'All filters', params: 'category=filters' }, { label: '3 nm and under', params: 'bandpass=3-nm-and-under' }, { label: '4 to 5 nm', params: 'bandpass=4-to-5-nm' }, { label: 'Filter drawers', params: 'category=filter-drawers' },
    ] },
    { title: 'Spacing and threads', links: [
      { label: 'Spacers', params: 'category=spacers' }, { label: 'Adapters', params: 'category=adapters' }, { label: 'M42 parts', params: 'thread=m42' }, { label: 'M48 parts', params: 'thread=m48' }, { label: 'M54 parts', params: 'thread=m54' },
    ] },
    { title: 'Viewing and power', links: [
      { label: 'Eyepieces', params: 'category=eyepieces' }, { label: 'Diagonals', params: 'category=diagonals' }, { label: 'Power', params: 'category=power' },
    ] },
  ],
}

export const TOOLS = [
  { id: 'sky', href: '/tools/sky-planner', title: 'Sky Explorer', line: 'See what is up tonight, from planets to nearly 15,000 deep-sky objects, and frame it for your gear.' },
  { id: 'backfocus', href: '/tools/backfocus', title: 'Backfocus calculator', line: 'Build the train between telescope and sensor to the millimeter.' },
  { id: 'power', href: '/tools/power-check', title: '12V power check', line: 'Find out what a battery label really holds, and how long it lasts in the cold.' },
  { id: 'weather', href: '/tools/weather-scorecard', title: 'Weather scorecard', line: 'Learn whether the cloud forecast runs too gloomy or too hopeful where you observe.' },
  { id: 'photo', href: '/tools/photo-check', title: 'Check my photo', line: 'Open an astronomy photo and see if focus, tracking and spacing were right.' },
] as const
export type ToolId = (typeof TOOLS)[number]['id']

/** Articles with a surprising number, shown on the homepage and in the menu. Four different stops on the light's path. */
export const FEATURED_ARTICLES = ['why-nebulae-look-gray', 'lucky-imaging', 'polar-alignment-accuracy', 'herschel-wedge-or-film']
