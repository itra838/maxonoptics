// Store-wide copy and settings that are not product data.

/**
 * Facts only the owner can confirm. A null shows nothing to customers, and a short owner note under `next dev`.
 * Fill one in and it appears at the buy box, in the cart and on the help page at once.
 */
export interface Policy { id: string; title: string; short: string | null; full: string[] | null; ask: string }

export const POLICIES: Policy[] = [
  { id: 'shipping', title: 'Shipping and delivery', short: null, full: null, ask: 'Shipping cost, carriers, and how long an in-stock order takes to leave.' },
  { id: 'returns', title: 'Returns', short: null, full: null, ask: 'Return window, condition, restocking fee, and who pays return shipping.' },
  { id: 'warranty', title: 'Warranty', short: null, full: null, ask: 'Who handles warranty claims, for how long, and which brands you are an authorized dealer for.' },
  { id: 'financing', title: 'Financing', short: null, full: null, ask: 'Financing provider and terms, once approved.' },
]

/** Where setup checks and reviews are sent. Until it is set, the form offers the summary to copy instead. */
export const SETUP_CHECK_ENDPOINT = process.env.NEXT_PUBLIC_SETUP_CHECK_ENDPOINT ?? ''
export const REVIEW_ENDPOINT = process.env.NEXT_PUBLIC_REVIEW_ENDPOINT ?? ''
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? ''

export const PILLARS = [
  { handle: 'telescopes', title: 'Telescopes', line: 'Tubes, Dobsonians and smart telescopes' },
  { handle: 'mounts', title: 'Mounts', line: 'Rated by what they really carry' },
  { handle: 'astrophotography', title: 'Astrophotography', line: 'Cameras, guiding and flat fields' },
  { handle: 'solar', title: 'Solar', line: 'Safe ways to look at the Sun' },
  { handle: 'accessories', title: 'Accessories', line: 'Filters, adapters, eyepieces and power' },
] as const

export interface MenuLink { label: string; params: string }
/** Mega-menu links are filters, so they can never point at an empty or made-up page. Empty ones are dropped. */
export const MENU: Record<string, { title: string; links: MenuLink[] }[]> = {
  telescopes: [
    { title: 'By design', links: [
      { label: 'Flat-field refractors', params: 'design=flat-field-refractor' }, { label: 'Refractors', params: 'design=refractor' }, { label: 'Dobsonians', params: 'design=dobsonian' },
      { label: 'Newtonians', params: 'design=newtonian' }, { label: 'Schmidt-Cassegrains', params: 'design=schmidt-cassegrain' }, { label: 'Maksutovs', params: 'design=maksutov' }, { label: 'Smart telescopes', params: 'design=smart-telescope' },
    ] },
    { title: 'By aperture', links: [
      { label: 'Under 60 mm', params: 'aperture=under-60-mm' }, { label: '60 to 80 mm', params: 'aperture=60-to-80-mm' }, { label: '81 to 110 mm', params: 'aperture=81-to-110-mm' }, { label: '111 to 160 mm', params: 'aperture=111-to-160-mm' }, { label: 'Over 160 mm', params: 'aperture=over-160-mm' },
    ] },
    { title: 'By what your mount carries', links: [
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
  { href: '/tools/sky-planner', title: 'Sky Explorer', line: 'See what is up tonight and how it frames in your camera.' },
  { href: '/tools/backfocus', title: 'Backfocus calculator', line: 'Build the train between telescope and sensor to the millimeter.' },
]
