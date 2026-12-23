// The articles follow starlight on its way in. These are its four stops, and the three things people come here to do.
export const STOPS = [
  { id: 'sky', title: 'In the sky', line: 'Moonlight, airglow and moving air get to the light before you do.' },
  { id: 'telescope', title: 'In the telescope', line: 'Mirrors, supports and warm glass each leave a mark on it.' },
  { id: 'camera', title: 'At the camera', line: 'Filters, pixels and software decide what is kept.' },
  { id: 'eye', title: 'In your eye', line: 'The last detector is the one you were born with.' },
] as const
export type StopId = (typeof STOPS)[number]['id']

export const GOALS = [
  { id: 'looking', title: 'I look through an eyepiece' },
  { id: 'planets', title: 'I want sharper planets' },
  { id: 'deep-sky', title: 'I photograph deep sky' },
] as const
export type GoalId = (typeof GOALS)[number]['id']

/** What the index needs to know about an article. Safe to send to the browser. */
export interface ArticleCard { slug: string; title: string; deck: string; stop: StopId; goals: GoalId[]; number: string; numberLabel: string; minutes: number; terms: string }

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/grey/g, 'gray')

/** Every word typed must appear somewhere in the article's title, summary, key number or terms. */
export function filterArticles<T extends ArticleCard>(list: T[], { goal, q }: { goal?: string | null; q?: string | null }) {
  const words = plain(q ?? '').split(/\s+/).filter(Boolean)
  return list.filter((a) => {
    if (goal && GOALS.some((g) => g.id === goal) && !a.goals.includes(goal as GoalId)) return false
    const text = plain(`${a.title} ${a.deck} ${a.number} ${a.numberLabel} ${a.terms}`)
    return words.every((w) => text.includes(w))
  })
}
