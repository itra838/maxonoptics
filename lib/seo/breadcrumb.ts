// Apart from schema.ts, because pages that run in the browser use it too.
import { absolute } from './site'

export interface Crumb { href?: string; label: string }
/** Links to a part of a page are left out, because each step has to be a page of its own. */
export function breadcrumbLd(trail: Crumb[]): Record<string, unknown> {
  const steps = trail.filter((t) => !t.href?.includes('#'))
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: steps.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.label, ...(t.href && { item: absolute(t.href) }) })),
  }
}
