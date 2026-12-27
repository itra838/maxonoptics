// The Sky Explorer spec sheet: what the PDF on /tools says. scripts/build-spec-sheet.tsx prints it.
// Counts, limits and lists come from the tool's own code. A test compares this text with the PDF on
// file, so a change to the tool that touches the sheet can't leave an old PDF behind. Server only.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { ReactNode } from 'react'
import gear from '@/data/astronomy/gear-presets.json'
import shells from '@/data/astronomy/satellite-shells.json'
import small from '@/data/astronomy/small-bodies.json'
import { GOAL_SNR, EXTRA_NOISE } from '@/lib/astronomy/exposure'
import { BARLOWS, BINOCULAR_FIELD_DEG, CROPS, DEFAULT_OVERLAP, LENSES_MM, MAX_PANELS, MAX_PANELS_PER_SIDE, OVERLAP_RANGE } from '@/lib/astronomy/framing'
import { GUST_CARE_KPH, LIMITS } from '@/lib/astronomy/go-nogo'
import { MAX_HORIZON_POINTS } from '@/lib/astronomy/horizon'
import { CATALOGUES } from '@/lib/astronomy/openngc'
import { CLIPS, FPS } from '@/lib/astronomy/planet-video'
import { ORBIT_DAYS } from '@/lib/astronomy/satellites'
import type { SmallBody } from '@/lib/astronomy/small-bodies'
import { asteroidLook, cometPhoto } from '@/lib/astronomy/small-body-photos'
import { EXTINCTION } from '@/lib/astronomy/sky-brightness'
import { ASTERISMS, CONSTELLATION_FACTS } from '@/lib/astronomy/sky-index'
import { STARS } from '@/lib/astronomy/star-catalog'
import { FINDER_FIELD } from '@/lib/astronomy/star-hop'
import { SUN_MIN_ALT } from '@/lib/astronomy/sun-day'
import { absolute } from '@/lib/seo/site'
import { FAINT_LIMIT } from '@/lib/sky-planner/faint-stars'
import { FEATURES } from '@/lib/sky-planner/features'
import { LAYER_INFO } from '@/lib/sky-planner/map-layers'
import { PLAN_STEPS, type StepId } from '@/lib/sky-planner/plan-path'
import { MAX_PROJECTS } from '@/lib/sky-planner/projects'
import { MAX_SETUPS } from '@/lib/sky-planner/setups'
import { MAX_TARGETS } from '@/lib/sky-planner/target-list'
import { SORTS } from '@/lib/sky-planner/target-filter'

/** What the PDF on file was printed from, with its size for the link on /tools. */
export const SPEC_KEY = path.join(process.cwd(), 'data', 'suite', 'spec-sheet.json')

const n = (x: number) => x.toLocaleString('en-US')
const list = (a: readonly string[], type: 'conjunction' | 'disjunction' = 'conjunction') => new Intl.ListFormat('en-US', { type }).format(a)
const cap = (x: string) => x[0].toUpperCase() + x.slice(1)
const rows = (file: string) => (JSON.parse(readFileSync(path.join(process.cwd(), 'public', 'data', file), 'utf8')) as { rows: unknown[] }).rows.length
const mph = (kph: number) => Math.round(kph / 1.609344)
const pct = (x: number) => `${Math.round(x * 100)}%`
const NGC = rows('openngc.json')
const NEBULAE = rows('nebulae.json')
const COMETS = small.bodies.filter((b) => b.kind === 'comet').length
const ASTEROIDS = small.bodies.length - COMETS
const about = (x: number) => n(Math.floor(x / 10) * 10)

const bodies = small.bodies as SmallBody[]
const LOOKS = { photo: 0, model: 0 }
for (const b of bodies) {
  const pic = b.kind === 'asteroid' ? asteroidLook(b)?.pic : undefined
  if (pic) LOOKS[pic]++
}
const COMET_PHOTOS = bodies.filter((b) => b.kind === 'comet' && cometPhoto(b)).length

type Row = readonly [string, ReactNode]

function Table({ rows: r, head }: { rows: readonly Row[]; head?: readonly [string, string] }) {
  return (
    <table>
      {head && <thead><tr><th scope="col">{head[0]}</th><th scope="col">{head[1]}</th></tr></thead>}
      <tbody>{r.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody>
    </table>
  )
}
const Section = ({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) => <section><h2>{title}</h2>{intro && <p className="intro">{intro}</p>}{children}</section>
const Figure = ({ src, alt, children }: { src: string; alt: string; children: ReactNode }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <figure><img src={src} alt={alt} /><figcaption>{children}</figcaption></figure>
)

/** What each planning step is for, and what it hands on. */
const STEPS: Record<StepId, readonly [string, string]> = {
  target: ['Take one from tonight’s ranked list, search by name, or tap it on the sky map.', 'A score out of 100, with the reasons for it'],
  frame: ['See the real field of your gear on the sky, turn the camera, or split it into a mosaic.', 'Center, camera angle and panels'],
  time: ['Compare the hours of tonight and the next 30 nights, with the Moon and your sky counted in.', 'The best hours, the meridian flip and the best nights'],
  photos: ['Get a photo length, a gain setting and total hours for your sky and filter. Shown with a camera set up.', 'A photo plan, and a project if it takes several nights'],
  list: ['Put several targets on your list and let it find the order and the time slots.', 'A timeline, the finish time, disk space, and a file for your capture software'],
  telescope: ['Align the mount, focus on a star, find the target, then follow the countdown.', 'The next thing to do, and when'],
  after: ['Log what you shot, check your photos and score the forecast.', 'Hours collected per filter, and a better plan for the next night'],
}

const PATH: readonly Row[] = [
  ['Place', 'US ZIP code, city search worldwide, a point on the map, or the device’s own location'],
  ['Sky darkness', 'Estimated from a world light pollution map (75° N to 60° S), or set by hand as Bortle class 1 to 9'],
  ['Horizon', `Drawn by hand, typed in, or loaded from a N.I.N.A. horizon file, with up to ${n(MAX_HORIZON_POINTS)} points. Targets count only once they clear it.`],
  ['Observing modes', 'Naked eye, eyepiece, or camera'],
  ['Gear', `${gear.telescopes.length} typical telescopes and lenses, ${gear.cameras.length} cameras and ${gear.eyepieces.length} eyepieces, or your own numbers: aperture, focal length, eyepiece field, pixel size and sensor size`],
  ['Saved setups', `Up to ${MAX_SETUPS} telescopes and ${MAX_SETUPS} places. Each place keeps its own darkness and horizon.`],
  ['Gear and the store', 'Gear saved in My rig opens here with its own numbers, and your setup here opens in My rig to see what fits it'],
]
const SKY: readonly Row[] = [
  ['Deep-sky objects', `${n(NGC + NEBULAE)}: ${n(NGC)} from OpenNGC and ${n(NEBULAE)} more nebulae`],
  ['Catalog numbers', list(CATALOGUES.map((c) => c.label.replace(/ \(.*/, '')))],
  ['Stars', `${n(STARS.length)} on the sky map, to magnitude 6. The framing chart goes to magnitude ${FAINT_LIMIT}.`],
  ['Constellations', `All ${CONSTELLATION_FACTS.size}, with figures and official borders, plus ${ASTERISMS.length} star patterns such as the Big Dipper`],
  ['Solar System', `The Moon, 7 planets and the Sun, about ${about(COMETS)} comets and ${about(ASTEROIDS)} bright asteroids, and bright satellites`],
  ['Map layers', cap(list(LAYER_INFO.map((l) => l.label.toLowerCase().replace('sun', 'Sun'))))],
  ['Search', 'By name, catalog number, Bayer letter or coordinates (J2000)'],
  ['Sky simulator', 'Six sliders: cloud, light pollution, seeing, transparency, Moon glow and haze. The map and the ranking follow.'],
]
const NIGHT: readonly Row[] = [
  ['Forecast reach', 'Cloud, gusts, rain, humidity and wind: 7 days, hourly. Seeing and transparency: 3 days, every 3 hours.'],
  ['Usable hour', `Cloud under ${LIMITS.cloud}%, gusts under ${mph(LIMITS.gustKph)} mph (${LIMITS.gustKph} km/h) and a chance of rain under ${LIMITS.rainPct}%`],
  ['Gust warning', `From ${mph(GUST_CARE_KPH)} mph (${GUST_CARE_KPH} km/h), where long exposures start to blur`],
  ['Dew risk', 'High when the air is within 3 °C (5.4 °F) of the dew point, watch within 5 °C (9 °F)'],
  ['No forecast', 'When a source can’t be reached, typical values stand in and are marked, and the night gets no verdict'],
]
const RANK: readonly Row[] = [
  ['Height', '30 points: at its highest that night (22) and now (8)'],
  ['Hardware fit', '17 points: brightness against your aperture, and size against your field'],
  ['Hours, Moon, sky', '13 points each: dark time above 30°, moonlight on it, and how much it suffers under your sky'],
  ['Appeal', '14 points: how bright it is, and whether it is a famous one'],
  ['Clouds', 'Lower every score by up to 35%'],
  ['Out of reach', 'What your gear can’t show drops to the bottom'],
]
const CHOOSE: readonly Row[] = [
  ['Filters', 'Kind, constellation, catalog, size, surface brightness, hours up, distance from the Moon, and fit in your frame'],
  ['Sorting', cap(list(SORTS.map((s) => s.label.toLowerCase().replace('moon', 'Moon'))))],
  ['Looking ahead', 'The next 30 nights with dark and Moon-free hours, and the best months of the year'],
]
const FRAME: readonly Row[] = [
  ['Frames', `Your own telescope, ${LENSES_MM.length} camera lenses from ${LENSES_MM[0]} to ${LENSES_MM.at(-1)} mm, or 10×50 binoculars (${BINOCULAR_FIELD_DEG}° assumed)`],
  ['Background', `Survey photos (DSS2, Pan-STARRS, 2MASS) or a star chart to magnitude ${FAINT_LIMIT}`],
  ['Camera angle', '0° to 179° in the frame, counted from north through east'],
  ['Mosaics', `Up to ${MAX_PANELS_PER_SIDE} panels a side and ${MAX_PANELS} in all. Overlap ${pct(OVERLAP_RANGE[0])} to ${pct(OVERLAP_RANGE[1])}, starting at ${pct(DEFAULT_OVERLAP)}. Each panel gets its own center and angle.`],
  ['Planets and Moon', `NASA photos at true size, tilt and phase, with Barlows up to ${BARLOWS.at(-1)}× and crops of ${list(CROPS.map(([w, h]) => `${w} × ${h}`))} pixels`],
  ['Readouts', 'Field, pixel scale, focal ratio, sampling for the seeing, share of the frame filled. For eyepieces: magnification, exit pupil and true field. All explained on the spot'],
]
const EXPOSE: readonly Row[] = [
  ['Photo length', `Long enough that read noise adds no more than ${pct(EXTRA_NOISE)} to the noise of the sky`],
  ['Gain or ISO', 'The setting that keeps the most room for bright stars at that length'],
  ['Total hours', `For three goals: a first look, a good photo or a deep one (signal-to-noise ${GOAL_SNR.first}, ${GOAL_SNR.good} and ${GOAL_SNR.deep} in the fainter parts)`],
  ['Filters', 'None, L, R, G, B, Hα, OIII, SII and dual-band'],
  ['Camera data', 'Typical values for each kind of camera, or your own from the Check My Photo camera test'],
  ['Planet video', `${CLIPS} clips at ${list(FPS.map(String), 'disjunction')} frames a second, in 8 or 16 bit, with clip length limited by the planet’s spin, and file sizes`],
  ['Color blur', 'How far the air spreads blue from red at that height, against the finest detail your aperture shows'],
]
const LIST: readonly Row[] = [
  ['Targets', `Up to ${MAX_TARGETS} on the list, each with its own frame, mosaic, photos and note. Remove one, or clear the whole list, with an undo`],
  ['Timeline', 'In 5-minute steps, above a lowest height of 20°, 30° or 40°, in the best order or yours. It works around bad weather in the forecast and moonlight, starts the Moon and planets at dusk, and avoids meridian flips where it can.'],
  ['Session totals', 'Photos, light, finish time, darks, flats and disk space, with pauses and changeovers counted in'],
  ['Projects', `Up to ${MAX_PROJECTS}, with hours wanted and collected per filter`],
]
const OUTSIDE: readonly Row[] = [
  ['Polar alignment', 'Polaris or Sigma Octantis on a 12 or 24-hour dial, upright or upside down'],
  ['Focus star', 'Bright single stars near the target, with a note when a flip lies between'],
  ['Find by hand', `Live height and direction, and star hops in steps that fit a ${FINDER_FIELD}° finder. Uses the phone’s compass if you allow it.`],
  ['Turn the camera', 'How far to turn, and which way, to match the planned angle'],
  ['Tonight live', 'A countdown to the next target, meridian flip, flats, moonrise and dawn'],
]
const VISITORS: readonly Row[] = [
  ['Comets, asteroids', 'Those within reach of your gear tonight, with brightness, height, distance, movement and the longest exposure before they blur. They go through all the planning steps.'],
  ['Their cards', 'Whether you can see it now and when it is at its best, how hard it is to photograph, how rare it is, and buttons to frame it or add it to your list. The Sun and satellites have cards too.'],
  ['Asteroid pictures', `${LOOKS.photo} real images from a large telescope and ${LOOKS.model} measured 3D shapes, each marked as what it is`],
  ['Comet pictures', `Dated photos of ${COMET_PHOTOS} comets. For every comet, the expected glow and tail are drawn to scale in the frame.`],
  ['The Sun', `Size, height, rise and set, the steadiest hours above ${SUN_MIN_ALT}°, the next eclipse from your place, and filter safety`],
  ['Moon and Sun mosaics', 'How many pictures cover the whole disk, and in what order'],
  ['Satellite trails', `The chance of a trail hour by hour, from ${n(Math.round(shells.count / 100) * 100)} low orbits, and which bright satellites cross your frame, up to ${ORBIT_DAYS} days ahead`],
]
const EXPORTS: readonly Row[] = [
  ['N.I.N.A.', 'CSV for the Legacy Sequencer: name, right ascension, declination and position angle. One row for each target or panel.'],
  ['ASIAIR', 'A mosaic table to paste in Plan mode, one target at a time: panel centers, angle, size, overlap, row and column'],
  ['SharpCap Pro', 'An annotation catalog, so your targets are labeled on the live image'],
  ['Calendar', 'An .ics file with a reminder an hour before the first target and 10 minutes before the others'],
  ['Horizon file', 'Plain text with direction and height, in the layout N.I.N.A. reads'],
  ['Link and print', 'A link that holds the targets and notes but not your place, and a printed plan'],
  ['Backup', 'One file with everything saved by our tools, to move to another device'],
]
const ACCURACY: readonly Row[] = [
  ['Sun, Moon, planets', 'Astronomy Engine, which states an accuracy of about 1 arcminute. Heights include the bending of light by the air.'],
  ['Stars, deep sky', 'Catalog positions turned to your date and place. Heights leave that bending out: about half a degree at the horizon, under 2 arcminutes above 30°.'],
  ['Comets, asteroids', 'Two-body orbits from NASA/JPL elements, refreshed daily. Positions are good to about an arcminute over weeks. A comet’s brightness is often off by a magnitude or two.'],
  ['Comet glow and tail', 'A rough estimate from brightness and distance to the Sun, fitted to a few recent comets. The real one can look quite different.'],
  ['Pole stars', 'Hipparcos positions with precession, nutation and the star’s own motion'],
  ['Light pollution', 'Checked against 4,066 sky meter readings from 2022 to 2025: the typical miss is 0.44 magnitudes, and 3 in 4 fall within one Bortle class'],
  ['Moonlight', `The Krisciunas and Schaefer model of 1991, with ${EXTINCTION} magnitudes lost per air mass`],
  ['Exposure hours', 'A guide, within about a factor of two. Assumes clear air and no Moon.'],
  ['Satellites', 'SGP4 with orbits from CelesTrak. Trail chances are averages, not a forecast of each satellite.'],
]
const LIMITS_KNOWN: readonly string[] = [
  'It plans the night but does not control a mount or camera.',
  'It needs a connection for forecasts, survey photos, new orbits and Wikipedia texts.',
  'Export files follow each program’s own format. Check the first import before you rely on it.',
  'Seeing forecasts are coarse. Trust what the stars look like that night.',
  'N.I.N.A., ASIAIR and SharpCap files leave out the Moon and planets, and place comets and asteroids for one night.',
]
const PRIVACY: readonly Row[] = [
  ['Account', 'None. Nothing to sign up for.'],
  ['Saved data', 'Setups, lists and projects stay in your browser, on your device'],
  ['Sent out', 'Forecasts are asked for through our server, with your coordinates rounded to about a kilometer (0.01°). A place name or ZIP code you search for goes to a lookup service the same way. Survey photos load straight from CDS in Strasbourg.'],
  ['Photos', 'Never uploaded'],
]
const SOURCES: readonly Row[] = [
  ['Forecasts', 'Open-Meteo (CC BY 4.0) and 7Timer!'],
  ['Deep-sky objects', 'OpenNGC by Mattia Verga (CC BY-SA 4.0). Sharpless 1959, Barnard 1927, Lynds 1962 and van den Bergh 1966, via VizieR (CDS)'],
  ['Stars, constellations', 'd3-celestial by Olaf Frohn (BSD). Hipparcos and Tycho-2 (ESA), compiled by Big Sky (MIT)'],
  ['Sky photos', 'Digitized Sky Survey (STScI/NASA, colored by CDS, CC BY-NC-SA 4.0), Pan-STARRS1 (STScI/MAST) and 2MASS (UMass/IPAC-Caltech, NASA/NSF), shown with CDS Aladin Lite'],
  ['Moon, planets, spacecraft', 'NASA, credited on each card'],
  ['Comets, asteroids', 'NASA/JPL Small-Body Database'],
  ['Asteroid pictures', 'ESO/M. Kornmesser/Vernazza et al./MISTRAL algorithm (ONERA/CNRS), and shapes from DAMIT, Charles University, Prague (both CC BY 4.0, cut out or drawn by us)'],
  ['Comet photos', 'Zwicky Transient Facility, via NASA/IPAC Infrared Science Archive'],
  ['Satellites', 'CelesTrak, computed with satellite.js (MIT)'],
  ['Light pollution', 'Hotham 2026, doi.org/10.5281/zenodo.23757708 (CC BY 4.0), rescaled to match Globe at Night readings'],
  ['Object texts, photos', 'Wikipedia (CC BY-SA) and Wikimedia Commons, credited on each card'],
]

const GROUPS = [...new Set(FEATURES.map((f) => f.group))]

export interface SheetImages { wordmark: string; dashboard: string; framing: string; planet: string; list: string; comet: string; asteroid: string }

/** The pages, Letter size. The build script measures each one and stops if a page overflows. */
export function SpecSheet({ images: im, edition }: { images: SheetImages; edition: string }) {
  const url = absolute('/tools/sky-planner')
  const show = url.replace(/^https?:\/\//, '')
  const pages: ReactNode[] = [
    <>
      <Section title="From plan to photo" intro="Once your place and gear are set, seven steps lead through the night. Each one hands its result to the next, a button takes you there, and you can jump to any step.">
        <ol className="steps">{PLAN_STEPS.map((p) => <li key={p.id}><div><h3>{p.label}</h3><p>{STEPS[p.id][0]}</p></div><p className="gives">{STEPS[p.id][1]}</p></li>)}</ol>
      </Section>
      <Section title="Parts you can show or hide" intro={`Sky Explorer has ${FEATURES.length} optional parts. Hide the ones you don’t need: what you saved in them is kept.`}>
        <div className="parts">{GROUPS.map((g) => <div key={g}><h3>{g}</h3><ul>{FEATURES.filter((f) => f.group === g).map((f) => <li key={f.id}>{f.label}</li>)}</ul></div>)}</div>
      </Section>
    </>,
    <>
      <Section title="Place and gear"><Table rows={PATH} /></Section>
      <Section title="Sky map and catalogs"><Table rows={SKY} /></Section>
      <Section title="Forecast and conditions"><Table rows={NIGHT} /></Section>
    </>,
    <>
      <Section title="Choosing a target" intro="Every object gets a score from 0 to 100 for your place, gear and time. The points are fixed, so the same night and setup always give the same order.">
        <div className="two"><Table rows={RANK} /><Table rows={CHOOSE} /></div>
      </Section>
      <Section title="Framing"><Table rows={FRAME} /></Section>
      <div className="figs">
        <Figure src={im.framing} alt="The Double Cluster on a star chart with the camera’s frame around it">The frame of an 80 mm telescope with an APS-C camera on the star chart</Figure>
        <Figure src={im.planet} alt="Jupiter close up at its real tilt, with Barlow and crop choices">Jupiter at its true tilt, with Barlow and crop choices. Photo: NASA/JPL/Space Science Institute</Figure>
      </div>
    </>,
    <>
      <Section title="Exposure and video"><Table rows={EXPOSE} /></Section>
      <Section title="The night’s list"><Table rows={LIST} /></Section>
      <Figure src={im.list} alt="Three targets on a timeline from dusk to dawn, each with its slot and meridian flip">Three targets in one night: the slot for each, its height, and the meridian flips</Figure>
    </>,
    <>
      <Section title="At the telescope"><Table rows={OUTSIDE} /></Section>
      <Section title="Sun, comets, asteroids and satellites"><Table rows={VISITORS} /></Section>
      <div className="figs">
        <Figure src={im.comet} alt="The card of comet 161P/Hartley-IRAS with a dated photo">Comet 161P. Photo: Zwicky Transient Facility, via NASA/IPAC Infrared Science Archive</Figure>
        <Figure src={im.asteroid} alt="The card of asteroid 4 Vesta with a real image of it">Asteroid 4 Vesta. Image: ESO/M. Kornmesser/Vernazza et al./MISTRAL algorithm (ONERA/CNRS), CC BY 4.0</Figure>
      </div>
    </>,
    <>
      <Section title="Files and exports"><Table rows={EXPORTS} /></Section>
      <Section title="Methods and accuracy"><Table rows={ACCURACY} /></Section>
      <Section title="Known limits"><ul className="plain">{LIMITS_KNOWN.map((l) => <li key={l}>{l}</li>)}</ul></Section>
    </>,
    <>
      <Section title="Requirements"><p>A current version of Chrome, Edge, Firefox or Safari on a computer, tablet or phone, with JavaScript on. Survey photos also need WebGL 2; without it, the star chart is used. Nothing to install.</p></Section>
      <Section title="Privacy and storage"><Table rows={PRIVACY} /></Section>
      <Section title="Data sources and licenses" intro="Sky Explorer is built on open data. Thank you to everyone who collects it and shares it."><Table rows={SOURCES} /></Section>
      <p className="legal">N.I.N.A., ASIAIR, SharpCap and other product names belong to their owners, who are not connected with this tool. Specifications can change as the tool develops; the newest edition of this sheet is at <a href={absolute('/tools')}>{absolute('/tools').replace(/^https?:\/\//, '')}</a>.</p>
    </>,
  ]
  return (
    <>
      <div className="page cover">
        <header>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="mark" src={im.wordmark} alt="Maxon" />
          <h1>Sky Explorer</h1>
          <p className="kind">Technical specification</p>
          <p className="lead">A free sky map and night planner for the browser. It joins the forecast, the sky above you and the limits of your own gear in one plan, from the first look at the weather to the last photo.</p>
        </header>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="hero" src={im.dashboard} alt="Sky Explorer: tonight’s conditions, the sky map facing Orion, and the best target for the setup" />
        <dl className="facts">
          {([
            [n(NGC + NEBULAE), 'deep-sky objects'],
            [String(CONSTELLATION_FACTS.size), 'constellations'],
            ['7 days', 'of hourly forecast'],
            ['3', 'capture programs it exports to'],
            ['Free', 'with no account'],
          ] as const).map(([v, l]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}
        </dl>
        <footer><a href={url}>{show}</a><span>Edition {edition}</span></footer>
      </div>
      {pages.map((p, i) => (
        <div className="page" key={i}>
          <div className="body">{p}</div>
          <footer><span>Maxon Sky Explorer: technical specification</span><span>{edition}</span><span>{i + 2} / {pages.length + 1}</span></footer>
        </div>
      ))}
    </>
  )
}

/** A fingerprint of the text, without pictures or date. */
export async function specKey(): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const blank = { wordmark: 'x', dashboard: 'x', framing: 'x', planet: 'x', list: 'x', comet: 'x', asteroid: 'x' }
  return createHash('sha256').update(renderToStaticMarkup(<SpecSheet images={blank} edition="" />)).digest('hex').slice(0, 16)
}
