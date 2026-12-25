// What a card says about an object with no Wikipedia article: only what the catalogue lists.
import { displayId, TYPE_LABEL } from './catalog'
import { ngcById } from './openngc'
import type { ScoredTarget } from './scoring'
import { CONSTELLATION_FACTS } from './sky-index'

const KIND: Partial<Record<ScoredTarget['type'], string>> = {
  galaxy: 'a system of billions of stars far outside our own Milky Way',
  'open-cluster': 'a loose group of stars that were born together',
  globular: 'a tight ball of very old stars',
  planetary: 'a shell of gas thrown off by a dying star',
  emission: 'a cloud of gas that glows by itself',
  reflection: 'a cloud of dust lit up by a nearby star',
  snr: 'what is left of a star that exploded',
  'dark-nebula': 'a cloud of dust that hides the stars behind it',
  nebula: 'a cloud of gas and dust between the stars',
}
/** Catalogue kinds whose own name says something the type does not. */
const LABELLED: Record<string, string> = {
  'Galaxy pair': 'two galaxies that appear side by side',
  'Galaxy trio': 'three galaxies that appear close together',
  'Galaxy group': 'several galaxies that appear close together',
  'Cluster with nebula': 'a group of stars together with a cloud of gas',
  'Stellar association': 'a loose, scattered group of stars',
}

const span = (arcmin: number) => (arcmin >= 60 ? `${(arcmin / 60).toFixed(1)}°` : arcmin >= 1 ? `${arcmin.toFixed(1)}′` : `${Math.round(arcmin * 60)}″`)

export function aboutTarget(t: Pick<ScoredTarget, 'id' | 'name' | 'type' | 'label' | 'constellation' | 'mag' | 'magKnown' | 'sizeArcmin' | 'sizeKnown'>): string {
  const label = (t.label ?? TYPE_LABEL[t.type] ?? 'Object').toLowerCase()
  const what = (t.label && LABELLED[t.label]) || KIND[t.type]
  const con = t.constellation ? (CONSTELLATION_FACTS.get(t.constellation)?.name ?? t.constellation) : null
  const out = [`${t.name} is ${/^[aeiou]/.test(label) ? 'an' : 'a'} ${label}${con ? ` in ${con}` : ''}${what ? `: ${what}` : ''}.`]
  const facts = [t.magKnown === false ? null : `magnitude ${t.mag.toFixed(1)}`, t.sizeKnown === false ? null : `${span(t.sizeArcmin[0])} across in the sky`].filter(Boolean)
  if (facts.length) out.push(`The catalogue lists it at ${facts.join(' and ')}.`)
  const n = t.id.startsWith('ngc:') ? ngcById(t.id) : null
  const also = n ? [n.name, ...n.other].filter((x) => x !== t.name && x !== displayId(t.id)) : []
  if (also.length) out.push(`It is also known as ${also.slice(0, 3).join(', ')}.`)
  out.push('We found no Wikipedia article for it.')
  return out.join(' ')
}
