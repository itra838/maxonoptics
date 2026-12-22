'use client'
import Link from 'next/link'
import { useMemo } from 'react'
import { BK7_INDEX, analyzeTrain, glassShift } from '@/lib/astronomy/backfocus'
import { CATALOG, resolveTrain } from '@/lib/backfocus/catalog'
import { encodeTrain } from '@/lib/backfocus/permalink'
import { REFERENCE_SHELF } from '@/lib/backfocus/reference-shelf'
import { dismissIssues, setRed, usePageUrl, useRed, useToday, useTrain } from '@/lib/backfocus/train-store'
import { BenchSchematic } from './BenchSchematic'
import { Drawer } from './fields'
import { SpecDrawer } from './SpecDrawer'
import { NowBar, Readout } from './Readout'
import { FieldSheet, FieldTuning } from './FieldTuning'
import { TrainBuilder } from './TrainBuilder'

function MathDrawer() {
  return (
    <Drawer title="Math and caveats" hint="Equations, assumptions, open cases">
      <div className="bf-math">
        <div>
          <h3>Equations</h3>
          <dl>
            <dt>Glass shift</dt>
            <dd className="bf-eq">Δ = t · (n − 1) / n</dd>
            <dt>Required length</dt>
            <dd className="bf-eq">R = nominal − seat offset + ΣΔ</dd>
            <dt>Difference</dt>
            <dd className="bf-eq">d = Σ part lengths − R</dd>
          </dl>
          <p>
            For N-BK7, n = {BK7_INDEX}, so a 3 mm filter shifts focus {glassShift(3, BK7_INDEX).toFixed(3)} mm. The common shortcut,
            a third of the thickness, gives 1.000 mm.
          </p>
        </div>
        <div>
          <h3>Assumptions</h3>
          <ul>
            <li>Lengths run shoulder to shoulder. Male threads are not counted, because they sit inside the next part.</li>
            <li>Glass counts only between the corrector and the sensor. Ahead of the corrector it moves the focuser, not this spacing.</li>
            <li>The index formula is paraxial. Very fast beams shift slightly more than it predicts.</li>
            <li>Every filter starts at the N-BK7 index, because makers rarely publish their substrate.</li>
            <li>Ring suggestions use common sizes down to 0.1 mm and assume matching threads.</li>
          </ul>
        </div>
        <div>
          <h3>Open cases</h3>
          <ul>
            <li>Camera windows and sensor cover glass also shift focus. Some makers fold that into the flange figure and some do not. Add the window as glass in the camera if yours does not.</li>
            <li>Published working distances carry their own tolerance, often unstated.</li>
            <li>Adjustable flatteners change their working distance with the setting.</li>
            <li>Telescopes with a built-in flattener may have no fixed spacing at all. Follow the maker’s figure.</li>
            <li>Threads are matched by name. Pitch, thread depth and vignetting are not checked.</li>
          </ul>
        </div>
      </div>
    </Drawer>
  )
}

export function BackfocusApp() {
  const { state, issues } = useTrain()
  const red = useRed()
  const page = usePageUrl()
  const today = useToday()
  const { train, analysis } = useMemo(() => {
    const t = resolveTrain(state)
    return { train: t, analysis: analyzeTrain(t) }
  }, [state])
  const url = `${page}?${encodeTrain(state)}`

  return (
    <div className="bf" data-red={red || undefined}>
      <div className="bf-screen">
        <header className="bf-head bf-wrap">
          <Link href="/tools" className="bf-brand" aria-label="Maxon Astronomy Suite, all tools">
            <span className="bf-wordmark" aria-hidden />
            <span aria-hidden>Astronomy Suite</span>
          </Link>
          <button type="button" role="switch" aria-checked={red} className="bf-switch" onClick={() => setRed(!red)}>
            Red light<span className="track" aria-hidden><span /></span>
          </button>
        </header>

        <main>
          <div className="bf-wrap">
            <div className="bf-title">
              <h1>Backfocus <span>&amp; Optical-Train Reference</span></h1>
              <p>Set the distance your corrector asks for against the distance your parts really add up to, filter glass included. <a href="#shelf-h" className="bf-jump">See the companion articles</a></p>
            </div>
            {issues.length > 0 && (
              <div className="bf-issues" role="status">
                <ul>{issues.map((i) => <li key={i}>{i}</li>)}</ul>
                <button type="button" className="bf-link" onClick={dismissIssues}>Dismiss</button>
              </div>
            )}
            <div className="bf-work">
              <NowBar analysis={analysis} />
              <TrainBuilder state={state} train={train} analysis={analysis} />
              <Readout train={train} analysis={analysis} />
            </div>
            <BenchSchematic train={train} analysis={analysis} />
            <FieldTuning train={train} analysis={analysis} url={url} />
            <SpecDrawer state={state} analysis={analysis} />
            <MathDrawer />
            <section className="bf-shelf" aria-labelledby="shelf-h">
              <h2 id="shelf-h">Reference shelf</h2>
              <p className="bf-help">Companion articles for this tool. Each title becomes a link when its article is published.</p>
              <ul>
                {REFERENCE_SHELF.map((r) => (
                  <li key={r.slug}>
                    {r.href ? <Link href={r.href}>{r.title}</Link> : <><span>{r.title}</span><span className="soon">Coming soon</span></>}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </main>
        <footer className="bf-footer bf-wrap">
          <span>Catalog revision {CATALOG.revision}. Your train is saved only in this page’s address.</span>
          <Link href="/">MaxonOptics</Link>
        </footer>
      </div>
      <FieldSheet train={train} analysis={analysis} today={today} />
    </div>
  )
}
