// Titles for the reference shelf. When an article's MDX file exists, set href and the title becomes a link.
export interface ShelfEntry {
  slug: string
  title: string
  href: string | null
}
export const REFERENCE_SHELF: ShelfEntry[] = [
  { slug: 'why-55mm-backfocus-is-a-starting-line', title: 'Why 55 mm Backfocus Is a Starting Line, Not a Guarantee', href: null },
  { slug: 'filter-glass-thickness-one-third-rule', title: 'Filter Glass Thickness: When the 1/3 Rule Applies and When It Doesn’t', href: '/articles/filter-thickness-backfocus' },
  { slug: 'mechanical-zero-vs-caliper-guesswork', title: 'Measuring Mechanical Zero vs. Caliper Guesswork on Reducers', href: null },
  { slug: 'backfocus-vs-sensor-tilt', title: 'Backfocus vs. Sensor Tilt: Reading Corner Stars Without Chasing Shims', href: '/articles/sensor-tilt-or-backfocus' },
  { slug: 'auditing-stack-discrepancies', title: 'Filter Wheels, Drawers, and OAGs: Auditing Stack Discrepancies Before Imaging', href: null },
]
