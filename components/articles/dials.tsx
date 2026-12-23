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
