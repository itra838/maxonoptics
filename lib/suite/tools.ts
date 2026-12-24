// The Maxon Astronomy Suite: one entry per tool, in order of importance. The selector and the
// placeholder pages read from here, so adding a tool is one entry plus its route.
export interface SuiteTool {
  slug: string
  href: string
  /** Short name shown in the lockup and on cards */
  name: string
  /** One-line promise */
  tagline: string
  description: string
  status: 'live' | 'soon'
  flagship?: boolean
}

export const SUITE_TOOLS: SuiteTool[] = [
  {
    slug: 'sky-planner',
    href: '/tools/sky-planner',
    name: 'Sky Explorer',
    tagline: 'Tonight’s sky, planned for your gear',
    description: 'Live seeing, cloud and Moon conditions for your location, a true-to-life interactive sky with over 12,000 galaxies, nebulae and clusters, tonight’s best targets ranked for your gear, and framing for any of them with your telescope, binoculars or camera lens, mosaics included.',
    status: 'live',
    flagship: true,
  },
  {
    slug: 'backfocus',
    href: '/tools/backfocus',
    name: 'Backfocus & Optical Train',
    tagline: 'Spacing that reaches focus',
    description: 'Stack your camera, filters, adapters and spacers and check the backfocus your flattener or reducer needs.',
    status: 'live',
  },
  {
    slug: 'power-check',
    href: '/tools/power-check',
    name: '12V Power & Cold Derating',
    tagline: 'What your battery label really means',
    description: 'See what a 3.2 or 3.7 V mAh label holds at 12 V, how long it runs your gear in the cold, and when a cold battery is safe to charge.',
    status: 'live',
  },
  {
    slug: 'weather-scorecard',
    href: '/tools/weather-scorecard',
    name: 'Weather Bias & Session Scorecard',
    tagline: 'How right was the forecast?',
    description: 'Score each session against what was forecast and learn how your local forecasts run too optimistic or too gloomy.',
    status: 'soon',
  },
]

export function suiteTool(slug: string): SuiteTool {
  const t = SUITE_TOOLS.find((x) => x.slug === slug)
  if (!t) throw new Error(`Unknown suite tool: ${slug}`)
  return t
}
