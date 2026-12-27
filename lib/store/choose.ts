// "Help me choose": four questions, two or three answers. Every reason is worked out from published facts, and
// every answer says one honest thing to know before buying. Nothing is ranked by margin or by brand.
import { boxEyepieces, hasOwnMount } from './box'
import { isCooled, n, usd, type StoreItem } from './item'
import type { Setup } from './setups'

export const QUESTIONS = [
  { id: 'see', title: 'What would you like to do?', options: [
    { id: 'eyes', label: 'Look with my own eyes' }, { id: 'phone', label: 'See galaxies on my phone, easily' }, { id: 'photos', label: 'Learn to take my own photos' }, { id: 'sun', label: 'Watch the Sun safely' },
  ] },
  { id: 'who', title: 'Who is it for?', options: [{ id: 'adult', label: 'Me, or another adult' }, { id: 'family', label: 'A child, or the whole family' }] },
  { id: 'where', title: 'Where will it be used?', options: [{ id: 'home', label: 'At home, in the yard' }, { id: 'car', label: 'Driven to a darker place' }, { id: 'trip', label: 'On trips, in a bag' }] },
  { id: 'spend', title: 'What would you like to spend?', options: [{ id: '200', label: 'Up to $200' }, { id: '500', label: 'Up to $500' }, { id: '1000', label: 'Up to $1,000' }, { id: '3000', label: 'Up to $3,000' }, { id: 'any', label: 'More than that' }] },
] as const
export type QuestionId = (typeof QUESTIONS)[number]['id']
export type Answers = { [K in QuestionId]: Extract<(typeof QUESTIONS)[number], { id: K }>['options'][number]['id'] }

/** Reads the address, and gives back only answers that exist. */
export function readAnswers(params: { get: (k: string) => string | null }): Partial<Answers> {
  return Object.fromEntries(QUESTIONS.flatMap((q) => { const v = params.get(q.id); return q.options.some((o) => o.id === v) ? [[q.id, v]] : [] }))
}
export const isComplete = (a: Partial<Answers>): a is Answers => QUESTIONS.every((q) => a[q.id])

export interface Choice {
  id: string
  href: string
  title: string
  price: number
  /** Set on a list of parts rather than one product */
  parts: number | null
  item: StoreItem
  setup: string | null
  label: string
  reasons: string[]
  know: string
  read: { slug: string; label: string } | null
}
type Candidate = Omit<Choice, 'label'> & { score: number }

const inches = (mm: number) => `${n(mm / 25.4)}-inch`
const shows = (mm: number) => (mm < 100 ? 'Shows craters on the Moon, Jupiter\'s four big moons and the rings of Saturn.' : mm < 150 ? 'Shows the bands of Jupiter, the rings of Saturn and the brighter star clusters.' : mm < 250 ? 'Splits big star clusters into single stars, and shows dozens of galaxies as soft gray patches.' : 'Shows spiral arms in the brightest galaxies from a dark place.')
const list = (v: string[]) => (v.length > 1 ? `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}` : v[0])
const lb = (i: StoreItem) => i.o.ota_weight_lbs
/** How well a weight suits the place it is used in. */
const carry = (w: number | undefined, where: Answers['where']) => (w === undefined ? -1 : where === 'trip' ? (w <= 5 ? 3 : w <= 8 ? 0 : -8) : where === 'car' ? (w <= 21 ? 1 : w <= 32 ? -1 : -4) : w <= 32 ? 0 : -2)
const travels = (i: StoreItem, where: Answers['where']) => { const w = lb(i); return w === undefined || where === 'home' ? [] : [where === 'trip' ? (w <= 8 ? `Weighs ${n(w)} lb, so it goes along in a bag.` : `Weighs ${n(w)} lb, which is a lot for a bag.`) : `The heaviest part is ${n(w)} lb.`] }

const product = (i: StoreItem, score: number, reasons: string[], know: string, read: Choice['read'] = null): Candidate => ({ id: i.handle, href: `/products/${i.handle}`, title: i.title, price: i.price, parts: null, item: i, setup: null, reasons, know, read, score })
const setup = (s: Setup, score: number, reasons: string[], know: string, read: Choice['read'] = null): Candidate => ({ id: s.slug, href: `/setups/${s.slug}`, title: s.goal, price: s.total, parts: s.parts.length, item: s.parts[0].item, setup: s.slug, reasons, know, read, score })

function eyes(a: Answers, items: StoreItem[]): Candidate[] {
  return items.filter((i) => i.kind === 'scope' && hasOwnMount(i) && i.o.aperture_mm).map((i) => {
    const mm = i.o.aperture_mm!
    const own = boxEyepieces(i)
    const small = i.tags.includes('tabletop') || i.tags.includes('beginner')
    const score = Math.min(mm, a.who === 'family' ? 160 : 260) / 40 + carry(lb(i), a.where) + (a.who === 'family' ? (small ? 2 : 0) - ((lb(i) ?? 0) > 25 ? 3 : 0) : 0)
    return product(i, score, [
      `${/^(8|11|18)\b/.test(inches(mm)) ? 'An' : 'A'} ${inches(mm)} ${i.x.design === 'dobsonian' ? 'mirror' : 'lens'}. ${shows(mm)}`,
      `Comes with ${list([i.x.design === 'dobsonian' ? 'its base' : 'its tripod', ...(own.length ? [`${own.map((e) => n(e)).join(' and ')} mm ${own.length > 1 ? 'eyepieces' : 'eyepiece'}`] : [])])}. Nothing else to buy.`,
      ...travels(i, a.where),
      ...(i.tags.includes('tabletop') ? ['Stands on a table or a sturdy box, at a good height for children.'] : []),
    ], 'Nebulae and galaxies look gray to the eye, never like the photos. You find things by hand, with a star map.', { slug: 'why-nebulae-look-gray', label: 'Why nebulae look gray' })
  })
}

function phone(a: Answers, items: StoreItem[]): Candidate[] {
  return items.filter((i) => i.kind === 'smart').map((i) => product(i, (i.o.aperture_mm ?? 0) / 15 + carry(lb(i), a.where), [
    'Finds and photographs galaxies and nebulae by itself. Color builds up on your phone in minutes.',
    'Works from a bright city, and several people can watch together.',
    ...(lb(i) ? [`Everything in one piece of ${n(lb(i)!)} lb.`] : []),
  ], 'There is no eyepiece to look through, and planets stay small.', { slug: 'smart-telescope-eq-mode', label: 'How to get sharper pictures from a smart telescope' }))
}

function photos(a: Answers, items: StoreItem[], setups: Setup[]): Candidate[] {
  const rigs = setups.filter((s) => s.parts.some((p) => p.item.kind === 'camera') && !s.parts.some((p) => p.item.kind === 'solar-scope')).map((s) => {
    const scope = s.parts.find((p) => p.item.kind === 'scope')?.item
    const deep = s.parts.some((p) => p.item.kind === 'camera' && isCooled(p.item))
    const mono = s.parts.some((p) => p.item.tags.includes('mono-camera') || p.item.kind === 'wheel')
    return setup(s, 8 - Math.abs(Math.log(s.total / 2500)) * 2 + (scope ? carry(lb(scope), a.where) : 0) - (mono ? 2 : 0) + (deep ? 1 : 0), [
      deep ? 'For nebulae, galaxies and star clusters.' : 'For the Moon and planets, recorded as short videos.',
      `${s.parts.length} parts, checked against each other, so nothing is missing on the first night.`,
      ...(scope ? travels(scope, a.where) : []),
    ], 'Plan on a few nights of learning before the pictures look the way you hoped.', deep ? { slug: 'polar-alignment-accuracy', label: 'How exact does polar alignment need to be?' } : { slug: 'lucky-imaging', label: 'How planet videos become sharp pictures' })
  })
  const trackers = items.filter((i) => i.tags.includes('star-tracker') && !i.x.saddle).map((i) => product(i, 4 + (a.where === 'trip' ? 3 : 0), [
    'Follows the stars, so a camera and lens you already own can take long exposures of the Milky Way.',
    'It is the cheapest honest way into photographing the night sky.',
  ], 'You need your own camera, lens and photo tripod.', { slug: 'polar-alignment-accuracy', label: 'How exact does polar alignment need to be?' }))
  return [...rigs, ...trackers, ...phone(a, items).map((c) => ({ ...c, score: 3.5 + (a.who === 'family' ? 2 : 0) }))]
}

function sun(a: Answers, items: StoreItem[], setups: Setup[]): Candidate[] {
  const viewers = items.filter((i) => i.tags.includes('eclipse')).map((i) => product(i, 2 + (a.who === 'family' ? 1 : 0), ['Enough for an eclipse, and for the largest sunspots.', 'One for each person, for the price of a snack.'], 'For your eyes alone. Never use them with a telescope or binoculars.'))
  const binos = items.filter((i) => i.tags.includes('solar-binoculars')).map((i) => product(i, 4 + (a.where === 'trip' ? 2 : 0), ['Shows sunspots and the edge of an eclipse, larger than any viewer.', 'The solar filters are built in, so there is nothing to fit or forget.'], 'They show the Sun only. Everything else is black.'))
  const rigs = setups.filter((s) => s.parts.some((p) => p.item.kind === 'solar-scope')).map((s) => setup(s, 7 + (a.where === 'trip' ? -1 : 0), ['Shows flames at the edge of the Sun, which change while you watch.', 'The mount follows the Sun by itself.'], 'It shows the Sun only. For the night sky you need another telescope.', { slug: 'solar-heat-filters', label: 'How solar filters keep you safe' }))
  return [...viewers, ...binos, ...rigs]
}

/** Best match, something cheaper, and a step up where one is worth it. Empty only when nothing suitable is on sale. */
export function choose(a: Answers, items: StoreItem[], setups: Setup[]): { choices: Choice[]; /** Nothing suitable fits the budget */ over: boolean } {
  const max = a.spend === 'any' ? Infinity : Number(a.spend)
  const pool = items.filter((i) => i.stock.canBuy)
  const all = (a.see === 'eyes' ? eyes(a, pool) : a.see === 'phone' ? phone(a, pool) : a.see === 'photos' ? photos(a, pool, setups.filter((s) => s.canBuy)) : sun(a, pool, setups.filter((s) => s.canBuy)))
    .sort((x, y) => y.score - x.score || x.price - y.price)
  const inside = all.filter((c) => c.price <= max)
  const strip = ({ score: _, ...c }: Candidate, label: string): Choice => ({ ...c, label })
  if (!inside.length) {
    const near = [...all].sort((x, y) => x.price - y.price)[0]
    return { choices: near ? [strip(near, `The nearest we have, from ${usd(near.price)}`)] : [], over: true }
  }
  const best = inside[0]
  const less = inside.find((c) => c.price <= best.price * 0.75)
  const up = all.find((c) => c.price > best.price * 1.15 && c.price <= Math.max(max * 1.3, best.price * 1.6) && c.id !== best.id)
  return {
    over: false,
    choices: [strip(best, 'Best match'), ...(less ? [strip(less, 'Spend less')] : []), ...(up ? [strip(up, up.price > max ? `A step up, ${usd(Math.ceil(up.price - max))} over` : 'A step up')] : [])],
  }
}
