'use client'
// Small calculators inside the articles. Each one runs a published formula from lib/articles/formulas.ts.
import { useId, useState } from 'react'
import * as f from '@/lib/articles/formulas'
import { LineChart } from './Chart'

type Values = Record<string, number>
interface Input { key: string; label: string; min: number; max: number; step: number; value: number; show: (v: number) => string }
interface DialDef { title: string; inputs: Input[]; run: (v: Values) => { answer: string; rows: [string, string][]; view?: React.ReactNode }; note: string }

const n = (v: number, d = 1) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
const sec = (v: number, d = 1) => `${n(v, d)}″`
const mm = (v: number) => `${v} mm`
const deg = (v: number) => `${v}°`
const inches = (v: number) => `${v} mm (${n(v / 25.4)} in)`
const times = (v: number) => (v < 1.05 ? 'about the same time' : `${n(v)} times as long`)

const range = (a: number, b: number, k: number) => Array.from({ length: k + 1 }, (_, i) => a + ((b - a) * i) / k)

export const DIALS = {
  averted: {
    title: 'Where to put the object in your eyepiece',
    inputs: [{ key: 'afov', label: 'Apparent field of your eyepiece', min: 40, max: 100, step: 1, value: 68, show: deg }],
    run: ({ afov }) => {
      const half = afov / 2, near = 8 / half, far = 14 / half, r = 92
      return {
        answer: `Look straight at a point ${Math.round(near * 100)}% to ${Math.round(far * 100)}% of the way from the object to the edge of the view.`,
        rows: [['8° away', `${Math.round(near * 100)}% of the way to the edge`], ['14° away', `${Math.round(far * 100)}% of the way to the edge`]],
        view: (
          <svg viewBox="0 0 200 200" role="img" aria-label="Eyepiece view with the object in the center and a ring showing where to point your gaze" className="mx-auto max-w-56">
            <circle cx="100" cy="100" r={r} fill="#0c1324" stroke="#46557c" />
            <circle cx="100" cy="100" r={r * ((near + far) / 2)} fill="none" stroke="#3f66c4" strokeOpacity="0.55" strokeWidth={r * (far - near)} />
            <ellipse cx="100" cy="100" rx="7" ry="3.5" fill="#dbe6ff" transform="rotate(-25 100 100)" />
            <text x="100" y="122" textAnchor="middle" style={{ fill: '#dbe6ff', fontSize: 10 }}>object</text>
            <text x="100" y={100 - r * ((near + far) / 2) + 3.5} textAnchor="middle" style={{ fill: '#fff', fontSize: 10, fontWeight: 600 }}>look here</text>
          </svg>
        ),
      }
    },
    note: 'Uses the 8° to 14° range measured by Alexander and colleagues with both eyes open. With one eye, avoid parking the object on the side toward your ear, where the blind spot sits.',
  },
  power: {
    title: 'What a change of eyepiece does',
    inputs: [
      { key: 'd', label: 'Telescope aperture', min: 60, max: 500, step: 5, value: 200, show: inches },
      { key: 'm', label: 'Magnification', min: 15, max: 400, step: 5, value: 65, show: (v) => `${v}×` },
      { key: 'size', label: 'Size of the object in the sky', min: 1, max: 60, step: 1, value: 5, show: (v) => `${v} arcminutes` },
    ],
    run: ({ d, m, size }) => {
      const ep = f.exitPupil(d, m), b = f.surfaceBrightness(ep)
      return {
        answer: ep > 7 ? 'The beam is wider than your pupil can open. Some of the telescope’s light misses your eye.' : ep >= 2 && ep <= 4 ? `An exit pupil of ${n(ep)} mm is a good first try for faint galaxies.` : ep > 4 ? `An exit pupil of ${n(ep)} mm keeps large, faint clouds bright. For a small galaxy, try more power.` : `At ${n(ep)} mm the view is dim. Good for small, bright targets and for splitting detail.`,
        rows: [['Exit pupil', `${n(ep)} mm`], ['Object and sky brightness, against the naked eye', `${n(b * 100, 0)}%`], ['Object looks this wide', `${n((size * m) / 60)}°`]],
      }
    },
    note: 'Geometry only, for a 7 mm eye pupil and no light lost in the glass. Object and sky dim together, so the contrast between them stays the same.',
  },
  moon: {
    title: 'What tonight’s Moon costs you',
    inputs: [
      { key: 'lit', label: 'Moon lit', min: 5, max: 98, step: 1, value: 93, show: (v) => `${v}%` },
      { key: 'sep', label: 'Distance from the Moon to your target', min: 15, max: 120, step: 5, value: 60, show: deg },
      { key: 'alt', label: 'Moon’s height above the horizon', min: 5, max: 85, step: 5, value: 30, show: deg },
      { key: 'sky', label: 'Your sky without a Moon', min: 18, max: 22, step: 0.1, value: 21.6, show: (v) => `${n(v)} mag per square arcsecond` },
    ],
    run: ({ lit, sep, alt, sky }) => {
      const phaseAngle = (Math.acos((2 * lit) / 100 - 1) * 180) / Math.PI
      const by = f.moonlight({ phaseAngle, separation: sep, moonZenith: 90 - alt, targetZenith: 30, darkSky: sky })
      const t = f.exposureFactor(by)
      return { answer: `For the same result you need ${times(t)}. One hour tonight is worth about ${Math.round(60 / t)} minutes without the Moon.`, rows: [['Sky becomes', `${n(sky - by)} mag per square arcsecond`], ['Brighter by', `${n(by)} magnitudes`]] }
    },
    note: 'Krisciunas and Schaefer’s 1991 model, for a target 60° up in clear air, no filter, and a sky that is your main source of noise. The authors found it accurate to between 8% and 23%.',
  },
  cooling: {
    title: 'What a warm mirror adds to tonight’s seeing',
    inputs: [
      { key: 'dt', label: 'Mirror warmer than the air by', min: 0, max: 10, step: 0.5, value: 2, show: (v) => `${n(v)} °C (${n(v * 1.8)} °F)` },
      { key: 'sky', label: 'Seeing from the sky alone', min: 0.8, max: 4, step: 0.1, value: 1.5, show: (v) => sec(v) },
    ],
    run: ({ dt, sky }) => {
      const m = f.mirrorSeeing(dt), t = f.combineSeeing(sky, m)
      return { answer: dt === 0 ? 'A mirror at air temperature adds nothing. You see what the sky allows.' : `Star images grow from ${sec(sky)} to about ${sec(t)}, which is ${n((t / sky - 1) * 100, 0)}% wider.`, rows: [['Blur from the mirror alone', sec(m, 2)], ['Sky and mirror together', sec(t, 2)]] }
    },
    note: 'Racine and colleagues’ 1991 fit, measured on a 3.6 m telescope. A small open tube can behave differently. Lowne’s 254 mm test mirror gave roughly half this blur, so treat the figure as the cautious end.',
  },
  twinkle: {
    title: 'How much a star flickers in your telescope',
    inputs: [
      { key: 'd', label: 'Telescope aperture', min: 60, max: 500, step: 10, value: 200, show: inches },
      { key: 'alt', label: 'Star’s height above the horizon', min: 15, max: 90, step: 5, value: 45, show: deg },
      { key: 't', label: 'Exposure', min: 1, max: 60, step: 1, value: 1, show: (v) => `${v} s` },
    ],
    run: ({ d, alt, t }) => {
      const s = f.flicker(d / 1000, t, alt)
      return { answer: `Its measured brightness typically wanders by about ${n(s * 100, s < 0.01 ? 2 : 1)}% from one exposure to the next.`, rows: [['Same star straight overhead', `${n(f.flicker(d / 1000, t, 90) * 100, 2)}%`], ['Same star, telescope twice as wide', `${n(f.flicker(d / 500, t, alt) * 100, 2)}%`]] }
    },
    note: 'Young’s formula at sea level, raised by the factor of 1.5 that Osborn and colleagues found at professional sites. It predicts a typical night, not yours.',
  },
  seeing: {
    title: 'Star size by aperture, in the air you have',
    inputs: [{ key: 's', label: 'Seeing', min: 0.8, max: 5, step: 0.1, value: 2, show: (v) => sec(v) }],
    run: ({ s }) => {
      const r0 = f.friedLength(s), ds = range(50, 500, 30)
      const best = ds.reduce((a, d) => (f.starWidth(d / 1000, s, { short: true }) < f.starWidth(a / 1000, s, { short: true }) ? d : a))
      return {
        answer: `Calm patches are about ${n(r0 * 100)} cm wide. In long exposures bigger is never worse. In a frozen moment, the average star is tightest near ${Math.round(best / 10) * 10} mm of aperture.`,
        rows: [],
        view: (
          <LineChart title="Star width against aperture" y={{ label: 'Star width, arcseconds', min: 0, max: Math.max(3, Math.ceil(s * 1.6)), ticks: range(0, Math.max(3, Math.ceil(s * 1.6)), Math.max(3, Math.ceil(s * 1.6))), unit: '″' }} x={{ label: 'Aperture, mm', min: 50, max: 500, ticks: [50, 100, 200, 300, 400, 500], unit: ' mm' }}
            series={[{ name: 'Long exposure', points: ds.map((d) => [d, f.starWidth(d / 1000, s)]) }, { name: 'Frozen moment, average', points: ds.map((d) => [d, f.starWidth(d / 1000, s, { short: true })]) }, { name: 'No air at all', dash: true, points: ds.map((d) => [d, f.starWidth(d / 1000, 1e-4)]) }]} />
        ),
      }
    },
    note: 'Our calculation from Fried’s 1966 formulas, for perfect optics in green light. Real optics, wind and focus add to every line.',
  },
  lucky: {
    title: 'How many sharp frames to expect',
    inputs: [
      { key: 'd', label: 'Telescope aperture', min: 100, max: 500, step: 10, value: 400, show: inches },
      { key: 's', label: 'Seeing', min: 0.8, max: 4, step: 0.1, value: 2, show: (v) => sec(v) },
      { key: 'w', label: 'Color of light', min: 450, max: 850, step: 10, value: 650, show: (v) => `${v} nm` },
      { key: 'k', label: 'Frames recorded', min: 1000, max: 50000, step: 1000, value: 10000, show: (v) => v.toLocaleString('en-US') },
    ],
    run: ({ d, s, w, k }) => {
      const q = d / 1000 / f.friedLengthAt(s, w), p = f.luckyChance(q)
      const some = p * k
      return {
        answer: q < 3.5 ? 'The air is calm for this aperture. Most frames should be usable, and the odds formula no longer applies.' : some < 1 ? 'Expect no frame near the telescope’s limit. Try a redder filter, a smaller aperture or another night.' : `About 1 frame in ${Math.round(1 / p).toLocaleString('en-US')} should come close to the telescope’s limit. That is ${Math.round(some).toLocaleString('en-US')} from this recording.`,
        rows: [['Aperture, in calm patches', n(q)]],
      }
    },
    note: 'Fried’s 1978 probability, which holds from about 3.5 calm patches across. It assumes perfect optics, perfect focus and frames short enough to freeze the air.',
  },
  shift: {
    title: 'Where your filter lands at your focal ratio',
    inputs: [
      { key: 'n', label: 'Working focal ratio', min: 1.8, max: 8, step: 0.1, value: 2.8, show: (v) => `f/${n(v)}` },
      { key: 'w', label: 'Filter bandwidth', min: 2.5, max: 12, step: 0.5, value: 3, show: (v) => `${n(v)} nm` },
    ],
    run: ({ n: ratio, w }) => {
      const s = f.filterShift(ratio), out = Math.abs(s) > w / 2, tight = Math.abs(s) > w / 4
      const X = (nm: number) => ((nm - 648) / 14) * 600 + 40
      return {
        answer: out ? 'On average the band has slid right off the hydrogen line. Use a wider filter, or one made for this focal ratio.' : tight ? 'The line sits near the edge of the band. A filter made for this focal ratio is worth it.' : 'The line stays well inside the band. An ordinary filter is fine here.',
        rows: [['Light arrives at up to', `${n(f.coneAngle(ratio))}°`], ['Average shift', `${n(-s, 2)} nm toward blue`], ['Shift at the edge of the beam', `${n(-f.edgeShift(ratio), 2)} nm toward blue`]],
        view: (
          <svg viewBox="0 0 680 150" role="img" aria-label="Filter band before and after the shift, with the hydrogen-alpha line at 656.3 nanometers">
            <path d="M40 116H640" stroke="#b4bed2" />{[648, 650, 652, 654, 656, 658, 660, 662].map((t) => <text key={t} x={X(t)} y="134" textAnchor="middle">{t}</text>)}
            <rect x={X(656.3 - w / 2)} y="44" width={(w / 14) * 600} height="72" fill="none" stroke="#5b6680" strokeDasharray="5 4" />
            <rect x={X(656.3 - w / 2 + s)} y="44" width={(w / 14) * 600} height="72" fill="#1f4fd8" fillOpacity="0.18" stroke="#1f4fd8" strokeWidth="2" />
            <path d={`M${X(656.3)} 30V116`} stroke="#c2620a" strokeWidth="3" /><text x={X(656.3)} y="20" textAnchor="middle" className="axis">hydrogen-alpha, 656.3 nm</text>
          </svg>
        ),
      }
    },
    note: 'Dashed: the band as printed on the box. Blue: its average position in your beam. Standard filter formula with an effective index of 2.0, which comes within 0.08 nm of Chroma’s published shifts from f/4 to f/2. The real band also smears out, which costs more light.',
  },
  obstruction: {
    title: 'Contrast with and without a secondary mirror',
    inputs: [{ key: 'e', label: 'Secondary size, as a share of the aperture’s width', min: 0, max: 50, step: 1, value: 33, show: (v) => `${v}%` }],
    run: ({ e }) => {
      const k = e / 100, xs = range(0, 1, 50)
      const loss = Math.max(...xs.slice(0, 45).map((v) => 1 - f.obstructedMtf(v, k) / f.obstructedMtf(v, 0)))
      return {
        answer: e === 0 ? 'No obstruction: the best a round aperture can do.' : `At worst you keep ${n((1 - loss) * 100, 0)}% of the contrast an unobstructed telescope of this size would show.`,
        rows: [['Light blocked', `${n(k * k * 100, 0)}%`]],
        view: <LineChart title="Contrast kept against size of detail" y={{ label: 'Contrast kept', min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1] }} x={{ label: 'Detail: coarse on the left, finest possible at 1', min: 0, max: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1] }} series={[{ name: 'No obstruction', dash: true, hue: 1, points: xs.map((v) => [v, f.obstructedMtf(v, 0)]) }, { name: `${e}% obstruction`, hue: 0, points: xs.map((v) => [v, f.obstructedMtf(v, k)]) }]} />,
      }
    },
    note: 'Our calculation of the contrast curve for a ring-shaped aperture, the case O’Neill solved in 1956. Perfect optics, perfect focus, no air.',
  },
  prism: {
    title: 'How far the air spreads the colors',
    inputs: [
      { key: 'alt', label: 'Height above the horizon', min: 12, max: 85, step: 1, value: 30, show: deg },
      { key: 'd', label: 'Telescope aperture', min: 60, max: 500, step: 10, value: 200, show: inches },
    ],
    run: ({ alt, d }) => {
      const s = f.dispersion(alt, 450, 650), l = f.dawes(d), k = 34
      return {
        answer: s > l ? `Blue and red land ${sec(s)} apart. That is ${n(s / l)} times the finest detail this telescope can split.` : `Blue and red land ${sec(s)} apart, less than the finest detail this telescope can split.`,
        rows: [['Blue to red, 450 to 650 nm', sec(s, 2)], ['Through a red filter, 600 to 700 nm', sec(f.dispersion(alt, 600, 700), 2)], ['Finest detail (Dawes’ limit)', sec(l, 2)]],
        view: (
          <svg viewBox="0 0 680 150" role="img" aria-label="A star’s blue, green and red images spread apart by the air" className="rounded-md bg-[#060913]">
            <g style={{ mixBlendMode: 'screen' }}>{([[450, '#3d63ff'], [550, '#1fae4e'], [650, '#ff4433']] as const).map(([w, c]) => <circle key={w} cx={340 + f.dispersion(alt, w, 550) * k} cy="70" r={Math.max(5, (l * k) / 2)} fill={c} style={{ mixBlendMode: 'screen' }} />)}</g>
            <path d={`M${340 - k / 2} 126h${k}`} stroke="#dbe6ff" strokeWidth="2" /><text x="340" y="143" textAnchor="middle" className="!fill-[#dbe6ff]">1 arcsecond</text>
            <text x="664" y="76" textAnchor="end" className="!fill-[#dbe6ff]">zenith side</text><text x="16" y="76" className="!fill-[#dbe6ff]">horizon side</text>
          </svg>
        ),
      }
    },
    note: 'Filippenko’s 1982 formulas at sea level and 10 °C. Drawn sideways to fit. In the sky the spread is vertical, with blue nearest the zenith.',
  },
  sampling: {
    title: 'Will drizzle help your setup?',
    inputs: [
      { key: 'p', label: 'Pixel size', min: 1.4, max: 9, step: 0.02, value: 3.76, show: (v) => `${n(v, 2)} µm` },
      { key: 'f', label: 'Focal length', min: 50, max: 2500, step: 10, value: 250, show: mm },
      { key: 's', label: 'Star width in your images', min: 1, max: 6, step: 0.1, value: 2.5, show: (v) => sec(v) },
    ],
    run: ({ p, f: focal, s }) => {
      const scale = f.pixelScale(p, focal), k = s / scale
      return { answer: k < 2.5 ? 'Your stars are undersampled. Drizzle can win back sharpness, if you dithered.' : 'Your stars already cover enough pixels. Drizzle would mostly make bigger files.', rows: [['Each pixel covers', sec(scale, 2)], ['Star width', `${n(k)} pixels`]] }
    },
    note: 'Uses Fruchter and Hook’s rule of thumb: fewer than about 2.5 pixels across a star’s width is undersampled. A star cannot measure much under two pixels wide, so for short focal lengths enter your sky’s seeing instead.',
  },
  glass: {
    title: 'What a filter adds to your spacing',
    inputs: [
      { key: 't', label: 'Glass in front of the camera, in total', min: 0, max: 8, step: 0.1, value: 3, show: (v) => `${n(v)} mm` },
      { key: 'bf', label: 'Spacing your flattener asks for', min: 40, max: 150, step: 1, value: 55, show: mm },
    ],
    run: ({ t, bf }) => {
      const s = f.glassShift(t)
      return { answer: `Set the distance to ${n(bf + s)} mm, measured with a ruler.`, rows: [['Add for the glass', `${n(s, 2)} mm`], ['Rule of thumb, one third', `${n(t / 3, 2)} mm`]] }
    },
    note: 'For common optical glass with an index of 1.517. Count every plate between the flattener and the sensor that its maker has not already included.',
  },
  fullwell: {
    title: 'How much room a pixel has left',
    inputs: [
      { key: 'fw', label: 'Full well at gain 0', min: 10, max: 100, step: 1, value: 40, show: (v) => `${v},000 electrons` },
      { key: 'g', label: 'Gain setting, in steps of 0.1 dB', min: 0, max: 400, step: 1, value: 252, show: (v) => `${v}` },
    ],
    run: ({ fw, g }) => {
      const e = f.fullWellAt(fw * 1000, g)
      return { answer: `About ${n(Math.round(e / 10) * 10, 0)} electrons before a star clips.`, rows: [['Share of the full room', `${n((e / fw) / 10)}%`], ['Exposure against gain 0, for the same star', `${n((e / fw) / 1000, 2)}×`]] }
    },
    note: 'Assumes the camera counts gain in steps of 0.1 dB, as ZWO and others do. Some brands use another scale. The maker’s chart is more exact.',
  },
  heat: {
    title: 'What the cooler buys you',
    inputs: [
      { key: 't', label: 'Sensor temperature', min: -20, max: 35, step: 1, value: 20, show: (v) => `${v} °C` },
      { key: 'd', label: 'Dark current at 0 °C', min: 0.001, max: 0.02, step: 0.001, value: 0.005, show: (v) => `${n(v, 3)} electrons per second` },
      { key: 's', label: 'Light from your sky', min: 0.02, max: 4, step: 0.02, value: 0.3, show: (v) => `${n(v, 2)} electrons per second` },
    ],
    run: ({ t, d, s }) => {
      const h = f.darkCurrent(d, 0, t, 5.5), x = Math.sqrt(1 + h / s) - 1
      return { answer: x < 0.03 ? 'Heat hardly matters here. Your sky makes nearly all the noise.' : `Heat adds about ${n(x * 100, 0)}% to the noise from your sky.`, rows: [['Heat signal', `${n(h, 3)} electrons per second`], ['Extra time to make up for it', `${n((h / s) * 100, 0)}%`]] }
    },
    note: 'Heat signal doubles about every 5.5 °C here. Read noise and warm pixels are left out. Sensors differ, so use your maker’s dark current.',
  },
  sub: {
    title: 'How long is long enough?',
    inputs: [
      { key: 'rn', label: 'Read noise at your gain', min: 0.7, max: 5, step: 0.1, value: 1.5, show: (v) => `${n(v)} electrons` },
      { key: 'sky', label: 'Your sky rate, per pixel', min: 0.02, max: 6, step: 0.02, value: 1, show: (v) => `${n(v, 2)} electrons per second` },
      { key: 'k', label: 'Sky signal, in units of read noise squared', min: 1, max: 30, step: 1, value: 10, show: (v) => `${v}×` },
    ],
    run: ({ rn, sky, k }) => {
      const t = f.swampTime(k, rn, sky)
      return { answer: `Expose for about ${t < 120 ? `${n(t, 0)} seconds` : `${n(t / 60)} minutes`}.`, rows: [['You reach', `${n(f.swampShare(k) * 100, 0)}% of a perfect camera’s result`], ['Twice as long would give', `${n(f.swampShare(2 * k) * 100, 0)}%`]] }
    },
    note: 'For faint detail where the sky is the main light. Stop earlier if stars you care about clip.',
  },
  lpfilter: {
    title: 'Does this filter help this target?',
    inputs: [
      { key: 'a', label: 'Target light the filter keeps', min: 5, max: 98, step: 1, value: 65, show: (v) => `${v}%` },
      { key: 'b', label: 'Sky light the filter keeps', min: 1, max: 98, step: 1, value: 60, show: (v) => `${v}%` },
    ],
    run: ({ a, b }) => {
      const g = a / 100 / Math.sqrt(b / 100)
      return { answer: g > 1.03 ? `It helps. The target stands out ${n(g, 2)} times as clearly in the same time.` : g > 0.97 ? 'It makes no real difference.' : `It hurts. You keep only ${n(g * 100, 0)}% of the clarity you had without it.`, rows: [['Break-even: target light needed', `${n(Math.sqrt(b / 100) * 100, 0)}%`], ['Time to match one hour without a filter', `${n(60 / g ** 2, 0)} minutes`]] }
    },
    note: 'Our own calculation, for faint detail under a sky that is the main source of noise.',
  },
  cityhours: {
    title: 'One dark hour, in city hours',
    inputs: [
      { key: 'city', label: 'Your sky at home', min: 17, max: 21.5, step: 0.1, value: 18, show: (v) => `${n(v)} mag per square arcsecond` },
      { key: 'dark', label: 'The sky you could drive to', min: 18, max: 22, step: 0.1, value: 21, show: (v) => `${n(v)} mag per square arcsecond` },
      { key: 'alt', label: 'Height of the target at home', min: 20, max: 90, step: 5, value: 60, show: deg },
    ],
    run: ({ city, dark, alt }) => {
      const t = f.exposureFactor(dark - city) * 10 ** (0.8 * 0.25 * (1 / Math.sin((alt * Math.PI) / 180) - 1))
      return { answer: t < 1.05 ? 'Stay at home. The other sky is no better.' : `One hour there, with the target overhead, is worth about ${n(t, t < 10 ? 1 : 0)} hours at home.`, rows: [['From the brighter sky', `${n(f.exposureFactor(dark - city))}×`], ['From looking through more air', `${n(10 ** (0.8 * 0.25 * (1 / Math.sin((alt * Math.PI) / 180) - 1)), 2)}×`]] }
    },
    note: 'For faint broadband targets such as galaxies. Assumes air that dims light by 0.25 magnitudes overhead, and leaves out the extra glow near a city horizon.',
  },
  offset: {
    title: 'What a forgotten offset does to a flat',
    inputs: [
      { key: 'v', label: 'Real light in the corner, against the center', min: 30, max: 95, step: 1, value: 60, show: (v) => `${v}%` },
      { key: 'flat', label: 'Flat frame, brightness in the center', min: 1000, max: 40000, step: 500, value: 5000, show: (v) => `${n(v, 0)} counts` },
      { key: 'o', label: 'Offset left in', min: 0, max: 2000, step: 50, value: 500, show: (v) => `${n(v, 0)} counts` },
    ],
    run: ({ v, flat, o }) => {
      const seen = ((v / 100) * flat + o) / (flat + o), err = v / 100 / seen - 1
      return { answer: o === 0 ? 'The flat reads correctly, and the corner is repaired.' : `The corner stays ${n(-err * 100)}% too dark.`, rows: [['The flat should read', `${v}%`], ['The flat does read', `${n(seen * 100)}%`]] }
    },
    note: 'Simple arithmetic, with the offset already removed from your picture but not from the flat.',
  },
  filterpupil: {
    title: 'Which eyepiece suits your nebula filter?',
    inputs: [
      { key: 'r', label: 'Focal ratio of your telescope', min: 4, max: 15, step: 0.5, value: 6, show: (v) => `f/${v}` },
      { key: 'p', label: 'Exit pupil you want', min: 1, max: 7, step: 0.5, value: 3.5, show: (v) => `${n(v)} mm` },
    ],
    run: ({ r, p }) => ({ answer: `Use an eyepiece of about ${n(r * p, 0)} mm.`, rows: [['City range for O-III, 2 to 5 mm', `${n(r * 2, 0)} to ${n(r * 5, 0)} mm eyepieces`], ['Dark-sky range, 3 to 7 mm', `${n(r * 3, 0)} to ${n(r * 7, 0)} mm eyepieces`]] }),
    note: 'Eyepiece focal length is exit pupil times focal ratio, whatever the size of the telescope.',
  },
  citypower: {
    title: 'How dark does more power make the sky?',
    inputs: [
      { key: 'd', label: 'Telescope aperture', min: 60, max: 400, step: 1, value: 102, show: inches },
      { key: 'm', label: 'Magnification', min: 10, max: 300, step: 1, value: 51, show: (v) => `${v}×` },
    ],
    run: ({ d, m }) => {
      const e = f.exitPupil(d, m)
      return { answer: e > 5 ? 'Too low for a city. Part of the beam may not even fit into your eye.' : e > 3 ? 'The sky still looks gray. Try the next shorter eyepiece.' : e >= 1 ? 'A good range for star clusters in the city.' : 'Dark sky, but stars start to swell. Good for double stars and small planetary nebulae.', rows: [['Exit pupil', `${n(e)} mm`], ['Sky brightness, against the naked eye', `${n(f.surfaceBrightness(e) * 100, 0)}%`], ['City range for this telescope, 3 to 1 mm', `${n(d / 3, 0)}× to ${n(d, 0)}×`]] }
    },
    note: 'Geometry only, for a 7 mm pupil and no light lost in the glass.',
  },
  coma: {
    title: 'How big is your coma-free spot?',
    inputs: [
      { key: 'r', label: 'Focal ratio of the mirror', min: 3, max: 10, step: 0.1, value: 5, show: (v) => `f/${n(v)}` },
      { key: 's', label: 'Field stop of the eyepiece, or sensor diagonal', min: 5, max: 46, step: 1, value: 27, show: mm },
    ],
    run: ({ r, s }) => {
      const d = 2 * f.comaFreeRadius(r)
      return { answer: d >= s ? 'The whole view is free of coma.' : `The sharp spot is ${n(d)} mm wide, out of ${s} mm that you see.`, rows: [['Share of the width', `${n(Math.min(1, d / s) * 100, 0)}%`], ['Share of the area', `${n(Math.min(1, d / s) ** 2 * 100, 0)}%`]] }
    },
    note: 'For a plain parabolic mirror without a corrector, against the usual limit for a perfect image. Your eye accepts more at low power. A camera with small pixels accepts little more.',
  },
  slope: {
    title: 'How fast does your mount wander?',
    inputs: [
      { key: 'a', label: 'Periodic error, plus or minus', min: 0.5, max: 40, step: 0.5, value: 20, show: (v) => sec(v) },
      { key: 'p', label: 'Time for one cycle', min: 3, max: 900, step: 1, value: 288, show: (v) => `${v} seconds` },
      { key: 't', label: 'Time between corrections', min: 0.5, max: 8, step: 0.5, value: 1, show: (v) => `${n(v)} seconds` },
    ],
    run: ({ a, p, t }) => {
      const s = f.errorSlope(a, p)
      return { answer: `At its fastest, the mount drifts ${sec(Math.min(2 * a, s * t), 2)} between two corrections.`, rows: [['Peak drift', `${n(s, 2)}″ per second`], ['Rhythm that keeps it below 0.5″', p < 8 && 0.5 / s < 1 ? 'too fast to guide out' : `${n(Math.min(10, 0.5 / s))} seconds or less`]] }
    },
    note: 'For a smooth, sine-shaped error. Real gears add faster ripples on top.',
  },
  rms: {
    title: 'What guiding does to your stars',
    inputs: [
      { key: 'w', label: 'Star size without guiding error', min: 1, max: 6, step: 0.1, value: 2.5, show: (v) => sec(v) },
      { key: 'ra', label: 'RMS in right ascension', min: 0.1, max: 2, step: 0.05, value: 0.6, show: (v) => sec(v, 2) },
      { key: 'dec', label: 'RMS in declination', min: 0.1, max: 2, step: 0.05, value: 0.4, show: (v) => sec(v, 2) },
    ],
    run: ({ w, ra, dec }) => {
      const a = f.guidedWidth(w, ra), b = f.guidedWidth(w, dec), hi = Math.max(a, b), lo = Math.min(a, b), e = Math.sqrt(1 - (lo / hi) ** 2)
      return { answer: e > 0.42 ? 'These stars will look stretched.' : `These stars will look round. Guiding makes them ${n(((a + b) / 2 / w - 1) * 100, 0)}% larger.`, rows: [['Star size', `${sec(a)} by ${sec(b)}`], ['Eccentricity (visible above about 0.42)', n(e, 2)]] }
    },
    note: 'Adds the blurs in squares, as for bell-shaped errors. RMS is per axis.',
  },
  flex: {
    title: 'How far does your guide scope lean?',
    inputs: [
      { key: 'um', label: 'Movement at one end', min: 0.5, max: 30, step: 0.5, value: 6, show: (v) => `${n(v)} micrometers` },
      { key: 'base', label: 'Distance between the mounting points', min: 30, max: 400, step: 10, value: 250, show: mm },
      { key: 'fl', label: 'Focal length of the main telescope', min: 200, max: 2800, step: 50, value: 1000, show: mm },
    ],
    run: ({ um, base, fl }) => {
      const a = f.flexAngle(um, base), px = a / f.pixelScale(3.76, fl)
      return { answer: `Stars trail by ${sec(a)}, or ${n(px)} pixels of 3.76 micrometers.`, rows: [['Movement that costs half a pixel', `${n((um * 0.5) / px, 2)} micrometers`], ['A human hair, for comparison', 'about 70 micrometers']] }
    },
    note: 'Movement divided by distance. It counts only the difference between guide scope and telescope.',
  },
  polar: {
    title: 'What your alignment error costs',
    inputs: [
      { key: 'e', label: 'Polar alignment error', min: 0.5, max: 60, step: 0.5, value: 5, show: (v) => `${n(v)}′` },
      { key: 't', label: 'Exposure', min: 0.5, max: 20, step: 0.5, value: 5, show: (v) => `${n(v)} minutes` },
      { key: 'dec', label: 'Declination of the target', min: 0, max: 85, step: 5, value: 40, show: deg },
      { key: 'd', label: 'Distance from the guide star on the sensor', min: 3, max: 40, step: 1, value: 15, show: mm },
    ],
    run: ({ e, t, dec, d }) => {
      const s = f.polarSmear(e, t, d, dec)
      return { answer: s < 2 ? 'With guiding, you will not see it.' : s < 3.76 ? 'With guiding, it stays below one common pixel.' : 'The corners will show curved stars. Align better or expose for less time.', rows: [['Smear at that distance', `${n(s)} micrometers`], ['Drift, if you do not guide', `${sec(f.polarDrift(e))} per minute`]] }
    },
    note: 'Worst direction of error. A common pixel is 3.76 micrometers wide. The formula fails very close to the pole.',
  },
  tip: {
    title: 'How close is your setup to tipping?',
    inputs: [
      { key: 'tel', label: 'Telescope with camera', min: 2, max: 20, step: 0.5, value: 9, show: (v) => `${n(v)} kg` },
      { key: 'off', label: 'How far it hangs out from the center', min: 5, max: 45, step: 1, value: 28, show: (v) => `${v} cm` },
      { key: 'stand', label: 'Tripod and mount', min: 2, max: 30, step: 0.5, value: 6.5, show: (v) => `${n(v)} kg` },
      { key: 'foot', label: 'Center to each foot', min: 25, max: 80, step: 1, value: 50, show: (v) => `${v} cm` },
      { key: 'bag', label: 'Weight hung under the middle', min: 0, max: 20, step: 1, value: 0, show: (v) => `${v} kg` },
    ],
    run: ({ tel, off, stand, foot, bag }) => {
      const c = (tel * off) / (tel + stand + bag), room = foot / 2 - c
      return { answer: room <= 0 ? 'It tips over if the load hangs between two legs.' : room < 10 ? 'It stands, but a gust or a bump can tip it.' : 'It stands with room to spare.', rows: [['Center of gravity, from the middle', `${n(c)} cm`], ['Edge between two feet', `${n(foot / 2)} cm`], ['Room left', `${n(Math.max(0, room))} cm`]] }
    },
    note: 'Level, hard ground and no wind. Soft soil and a tall setup are worse. This is a guide, not a safety certificate.',
  },
  turn: {
    title: 'How fast does the field turn?',
    inputs: [
      { key: 'lat', label: 'Your latitude', min: 0, max: 65, step: 1, value: 40, show: deg },
      { key: 'alt', label: 'Height of the target', min: 15, max: 85, step: 1, value: 60, show: deg },
      { key: 'az', label: 'Direction, from north through east', min: 0, max: 360, step: 5, value: 180, show: (v) => `${v}°${v === 180 ? ' (south)' : v === 90 ? ' (east)' : v === 270 ? ' (west)' : v % 360 === 0 ? ' (north)' : ''}` },
    ],
    run: ({ lat, alt, az }) => {
      const r = f.fieldTurn(lat, az, alt), t = r > 0 ? (0.003 / 2 / ((r * Math.PI) / 180)) * 60 : Infinity
      return { answer: t > 180 ? 'The field hardly turns here. Level mode is fine.' : `Stars 2 mm from the center smear by one 3 micrometer pixel in ${n(t, 0)} seconds.`, rows: [['Turning', `${n(r, 2)}° per minute`], ['In one hour at this rate', `${n(r * 60, 0)}°`]] }
    },
    note: 'For a telescope on a level base. The rate changes as the target moves across the sky.',
  },
  etalontilt: {
    title: 'What a small tilt does',
    inputs: [{ key: 'a', label: 'Tilt', min: 0, max: 1.5, step: 0.05, value: 0.5, show: (v) => `${n(v, 2)}°` }],
    run: ({ a }) => {
      const s = f.etalonTilt(a)
      return { answer: s < 0.1 ? 'Still on the line.' : `The band moves ${n(s, 2)} Å toward blue. A 0.7 Å filter set on the line now passes ${n(f.etalon(s, 0.7) * 100, 0)}% of its best at the center of the line.`, rows: [['Filter with an air gap', `${n(s, 2)} Å`], ['Filter with a solid spacer (index 1.6)', `${n(f.etalonTilt(a, 1.6), 2)} Å`]] }
    },
    note: 'Textbook formula for a filter with two flat mirrors, at 656.3 nm.',
  },
  heatload: {
    title: 'How much heat does your telescope collect?',
    inputs: [
      { key: 'd', label: 'Telescope aperture', min: 40, max: 280, step: 5, value: 100, show: inches },
      { key: 'x', label: 'Filter position: width of the beam there', min: 10, max: 100, step: 5, value: 50, show: (v) => `${v}% of the full width` },
    ],
    run: ({ d, x }) => {
      const w = 1000 * Math.PI * (d / 2000) ** 2
      return { answer: `About ${n(w)} watts, packed ${n((100 / x) ** 2, x > 70 ? 1 : 0)} times as tightly as at the front.`, rows: [['Sunlight collected', `${n(w)} W`], ['Heat at that spot', `${n(0.1 * (100 / x) ** 2)} W per square centimeter`]] }
    },
    note: 'For full sunlight of 1,000 watts per square meter and no filter in front. An estimate for understanding, never a basis for combining parts.',
  },
  cak: {
    title: 'What can your telescope resolve on the Sun?',
    inputs: [{ key: 'd', label: 'Telescope aperture', min: 40, max: 150, step: 5, value: 80, show: inches }],
    run: ({ d }) => {
      const at = (nm: number) => ((1.02 * nm * 1e-6) / d) * f.ARCSEC
      return { answer: `In calcium-K light, details down to ${sec(at(393.4), 2)}, or about ${n(at(393.4) * 725, 0)} km on the Sun.`, rows: [['Calcium-K, 393 nm', sec(at(393.4), 2)], ['Green continuum, 540 nm', sec(at(540), 2)], ['Hydrogen-alpha, 656 nm', sec(at(656.3), 2)]] }
    },
    note: 'Width of a perfect star image. Daytime air is often worse than 2″, so large telescopes rarely reach these figures.',
  },
  voltage: {
    title: 'How many volts reach your mount?',
    inputs: [
      { key: 'v', label: 'Voltage at the battery', min: 11.5, max: 14, step: 0.1, value: 12.8, show: (v) => `${n(v)} V` },
      { key: 'g', label: 'Cable gauge, higher is thinner', min: 12, max: 22, step: 2, value: 18, show: (v) => `${v} AWG` },
      { key: 'm', label: 'Cable length, one way', min: 0.5, max: 15, step: 0.5, value: 5, show: (v) => `${n(v)} m` },
      { key: 'a', label: 'Current', min: 0.5, max: 12, step: 0.5, value: 5, show: (v) => `${n(v)} A` },
    ],
    run: ({ v, g, m, a }) => {
      const lost = f.voltsLost(g, m, a), at = Math.max(0, v - lost)
      return { answer: `${n(at)} V arrive. ${at < 11 ? 'That is below what many cameras accept.' : at < 11.8 ? 'That is close to the limit for some devices.' : 'That is fine for most equipment.'}`, rows: [['Lost in the cable', `${n(lost, 2)} V`], ['Turned into heat', `${n(lost * a)} W`]] }
    },
    note: 'Copper at 20 °C, without plugs. Each worn plug can add a tenth of a volt or more. Stay within the current rating of your cable.',
  },
  pwm: {
    title: 'What the camera feels when a heater pulses',
    inputs: [
      { key: 'a', label: 'Current of the strap at full power', min: 0.3, max: 5, step: 0.1, value: 2, show: (v) => `${n(v)} A` },
      { key: 'd', label: 'Controller setting', min: 5, max: 95, step: 5, value: 10, show: (v) => `${v}%` },
      { key: 'g', label: 'Gauge of the shared cable', min: 12, max: 22, step: 2, value: 18, show: (v) => `${v} AWG` },
      { key: 'm', label: 'Length of the shared cable', min: 0.5, max: 10, step: 0.5, value: 5, show: (v) => `${n(v)} m` },
    ],
    run: ({ a, d, g, m }) => ({ answer: `The supply dips by ${n(f.voltsLost(g, m, a), 2)} V in every pulse, at any setting.`, rows: [['Current in the pulse', `${n(a)} A`], ['Average current', `${n((a * d) / 100, 2)} A`]] }),
    note: 'Cable resistance only. The battery and plugs add to the dip, and filters inside your camera take most of it away again.',
  },
  dew: {
    title: 'How close are you to dew?',
    inputs: [
      { key: 't', label: 'Air temperature', min: -10, max: 30, step: 1, value: 10, show: (v) => `${v} °C` },
      { key: 'h', label: 'Humidity', min: 50, max: 100, step: 1, value: 80, show: (v) => `${v}%` },
    ],
    run: ({ t, h }) => {
      const p = f.dewPoint(t, h), gap = t - p
      return { answer: gap < 2 ? 'Dew is certain. Use heat, or pack up if fog comes.' : gap < 5 ? 'A lens facing the sky will probably fog. Use a shield and a little heat.' : 'A dew shield alone should do.', rows: [['Dew point', `${n(p)} °C`], ['Glass may cool by', `${n(gap)} °C before it fogs`]] }
    },
    note: 'Lawrence’s rule of thumb, good for humidity above 50%. The advice assumes that glass facing a clear sky cools a few degrees below the air.',
  },
  nightdata: {
    title: 'How many gigabytes is one night?',
    inputs: [
      { key: 'mp', label: 'Camera', min: 2, max: 62, step: 1, value: 26, show: (v) => `${v} megapixels` },
      { key: 's', label: 'Exposure', min: 5, max: 600, step: 5, value: 120, show: (v) => `${v} seconds` },
      { key: 'h', label: 'Hours of imaging', min: 1, max: 12, step: 0.5, value: 7, show: (v) => `${n(v)} hours` },
    ],
    run: ({ mp, s, h }) => {
      const frames = Math.floor((h * 3600) / s), gb = (frames * mp * 2) / 1000
      return { answer: `About ${n(gb, gb < 10 ? 1 : 0)} GB in ${n(frames, 0)} frames.`, rows: [['One frame', `${mp * 2} MB`], ['Copying at 20 MB per second over Wi-Fi', gb / 0.02 / 60 > 90 ? `${n(gb / 0.02 / 3600)} hours` : `${n(gb / 0.02 / 60, 0)} minutes`]] }
    },
    note: 'Raw 16-bit files without compression, and no pause between frames.',
  },
} satisfies Record<string, DialDef>

export function Dial({ id }: { id: string }) {
  const def = (DIALS as Record<string, DialDef>)[id]
  if (!def) throw new Error(`Unknown calculator "${id}"`)
  const uid = useId()
  const [v, setV] = useState<Values>(() => Object.fromEntries(def.inputs.map((i) => [i.key, i.value])))
  const out = def.run(v)
  return (
    <section className="dial" aria-labelledby={`${uid}-t`}>
      <h3 id={`${uid}-t`} className="h-sub">{def.title}</h3>
      <div className={`mt-3 grid gap-x-8 gap-y-3 ${def.inputs.length > 1 ? 'sm:grid-cols-2' : ''}`}>
        {def.inputs.map((i) => (
          <div key={i.key}>
            <label htmlFor={`${uid}-${i.key}`} className="flex flex-wrap justify-between gap-x-3 text-[14px] font-[550]"><span>{i.label}</span><b className="font-[700]">{i.show(v[i.key])}</b></label>
            <input id={`${uid}-${i.key}`} type="range" min={i.min} max={i.max} step={i.step} value={v[i.key]} aria-valuetext={i.show(v[i.key])} onChange={(e) => setV({ ...v, [i.key]: Number(e.target.value) })} />
          </div>
        ))}
      </div>
      <output htmlFor={def.inputs.map((i) => `${uid}-${i.key}`).join(' ')} className="dial-answer">{out.answer}</output>
      {out.view && <div className="mt-4">{out.view}</div>}
      {out.rows.length > 0 && <dl className="dial-rows">{out.rows.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>}
      <p className="small dim mt-3">{def.note}</p>
    </section>
  )
}
