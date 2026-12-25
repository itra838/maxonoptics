// The Maxon Astronomy Suite: one entry per tool, in order of importance. The selector and the
// placeholder pages read from here, so adding a tool is one entry plus its route.
export interface SuiteTool {
  slug: string
  href: string
  /** Short name shown in the lockup and on cards */
  name: string
  /** One-line promise */
  tagline: string
  /** Two sentences at most: the card on /tools and structured data */
  description: string
  /** The longer version, for a first visit to the tool itself */
  about?: string
  /** PDF with the full specification, printed by scripts/build-spec-sheet.tsx */
  specSheet?: string
  /** For search results: a title of up to 46 characters (" | MaxonOptics" is added), a description of 70 to 160, and a few words for the list on /tools */
  seo: { title: string; description: string; short: string }
  status: 'live' | 'soon'
  flagship?: boolean
}

export const SUITE_TOOLS: SuiteTool[] = [
  {
    slug: 'sky-planner',
    href: '/tools/sky-planner',
    name: 'Sky Explorer',
    tagline: 'Tonight’s sky, planned for your gear',
    description: 'Check the forecast, find tonight’s best targets for your gear, frame them and send the plan to N.I.N.A., ASIAIR or SharpCap. Covers nearly 15,000 deep-sky objects, plus planets, comets and asteroids.',
    about: 'Live seeing, cloud and Moon conditions for your location, a true-to-life interactive sky with nearly 15,000 galaxies, nebulae and clusters, tonight’s best targets ranked for your gear, and framing for any of them with your telescope, binoculars or camera lens: zoom in on the sky photo, look around the whole sky, see planets close up through a Barlow, and plan mosaics. Draw the trees and roofs around you and every time takes them into account. Save targets to a list to get a timeline for the whole night, count photos, time and disk space, and send the plan to N.I.N.A., ASIAIR or SharpCap. Find out how long to expose, at which gain and how many hours a target needs under your sky, track projects over several nights, and switch between telescopes and places. Outside, it helps with polar alignment, a focus star, star hopping and a live countdown, and it covers comets, asteroids, the Sun by day, planet videos and satellite trails. Hide the parts you don’t need.',
    seo: {
      title: 'Sky Explorer: Tonight’s Sky Map and Planner',
      description: 'See what is up tonight from where you are: live seeing and cloud, an interactive sky map with nearly 15,000 deep-sky objects, and framing for your own gear.',
      short: 'a sky map and night planner',
    },
    specSheet: '/downloads/maxon-sky-explorer-spec-sheet.pdf',
    status: 'live',
    flagship: true,
  },
  {
    slug: 'backfocus',
    href: '/tools/backfocus',
    name: 'Backfocus & Optical Train',
    tagline: 'Spacing that reaches focus',
    description: 'Stack your camera, filters, adapters and spacers and check the backfocus your flattener or reducer needs.',
    seo: {
      title: 'Backfocus Calculator for Astrophotography',
      description: 'Add up your camera, filters, adapters and spacers, and see if the sensor sits where your flattener or reducer needs it. Filter glass shift included.',
      short: 'a backfocus calculator',
    },
    status: 'live',
  },
  {
    slug: 'power-check',
    href: '/tools/power-check',
    name: '12V Power & Cold Derating',
    tagline: 'What your battery label really means',
    description: 'See what a 3.2 or 3.7 V mAh label holds at 12 V, how long it runs your gear in the cold, and when a cold battery is safe to charge.',
    seo: {
      title: '12V Battery Runtime Calculator for Telescopes',
      description: 'See what a 3.2 V or 3.7 V mAh label really holds at 12 V, how long a battery runs your telescope in the cold, and when it is safe to charge.',
      short: 'a 12V battery runtime calculator',
    },
    status: 'live',
  },
  {
    slug: 'weather-scorecard',
    href: '/tools/weather-scorecard',
    name: 'Weather Bias & Session Scorecard',
    tagline: 'How right was the forecast?',
    description: 'Say how cloudy a night really was, and the tool looks up what was forecast the day before. After five nights it shows whether forecasts run too gloomy or too hopeful where you observe, and what keeps cutting your nights short.',
    seo: {
      title: 'Astronomy Forecast Accuracy Scorecard',
      description: 'Score each night against what was forecast, and learn whether cloud forecasts run too gloomy or too hopeful where you observe. Free, no account.',
      short: 'a forecast scorecard',
    },
    status: 'live',
  },
  {
    slug: 'photo-check',
    href: '/tools/photo-check',
    name: 'Check My Photo',
    tagline: 'What your stars say',
    description: 'Open an astronomy photo and find out if focus, tracking and spacing were right. It compares the corners, names the photos of a night to leave out, reads a focus mask, checks mirror alignment and measures your camera’s noise. Photos never leave your device.',
    seo: {
      title: 'Astrophotography Checker: FITS Viewer, FWHM',
      description: 'Open a FITS, XISF, PNG or JPG photo and see star size, focus, tilt and backfocus errors, and which photos of a night to leave out. Nothing is uploaded.',
      short: 'a photo and star checker',
    },
    status: 'live',
  },
]

export function suiteTool(slug: string): SuiteTool {
  const t = SUITE_TOOLS.find((x) => x.slug === slug)
  if (!t) throw new Error(`Unknown suite tool: ${slug}`)
  return t
}
