// The invented brands of the concept store. Their logos are drawn in components/store/BrandLogo.tsx.
export interface Brand { slug: string; name: string; tagline: string }

export const BRANDS = [
  { slug: 'velmora', name: 'Velmora', tagline: 'Refractors, compact telescopes and eyepieces' },
  { slug: 'tarnfield', name: 'Tarnfield', tagline: 'Dobsonians and Newtonians' },
  { slug: 'quorvane', name: 'Quorvane', tagline: 'Astronomy cameras and controllers' },
  { slug: 'drexmoor', name: 'Drexmoor', tagline: 'Mounts, trackers and tripods' },
  { slug: 'osterfell', name: 'Osterfell', tagline: 'Safe solar viewing' },
  { slug: 'lumenwick', name: 'Lumenwick', tagline: 'Filters for city and dark skies' },
  { slug: 'brackwater', name: 'Brackwater', tagline: 'Adapters, power and field gear' },
] as const satisfies readonly Brand[]

export type BrandSlug = (typeof BRANDS)[number]['slug']
export const brandBySlug = (slug: string) => BRANDS.find((b) => b.slug === slug)
