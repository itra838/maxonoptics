'use client'
// Camera test: gain and read noise from two bright and two dark photos.
import { useRef, useState } from 'react'
import { NumField, TextField } from '@/components/backfocus/fields'
import { CAMERA_PROBLEMS } from '@/lib/photo-check/advice'
import type { CameraReading } from '@/lib/photo-check/camera'
import { removeCamera, saveCamera, useCameras } from '@/lib/photo-check/cameras'
import { ask } from '@/lib/photo-check/client'
import type { CameraFile } from '@/lib/photo-check/worker'
import { Drop, Status, n0, nx, why, type Job } from './parts'

interface Four { files: File[]; /** Brightest first */ info: CameraFile[]; full: number }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

function Save({ reading, info }: { reading: CameraReading; info: CameraFile }) {
  const [name, setName] = useState(info.facts.camera ?? '')
  const [gain, setGain] = useState<number | null>(info.facts.gain)
  const [message, setMessage] = useState('')
  return (
    <div className="ph-save">
      <div className="ph-fields">
        <TextField label="Camera" max={60} value={name} onChange={setName} />
        <NumField showLabel="Gain or ISO setting" label="Gain or ISO setting" unit="" min={0} max={1000000} value={gain} onChange={(v) => setGain(v ?? null)} />
      </div>
      <div className="bf-actions ws-lead">
        <button type="button" className="bf-btn" disabled={!name.trim()} onClick={() => {
          const { ePerAdu, readNoiseE, fullWellE, offsetAdu } = reading
          setMessage(saveCamera({ camera: name.trim(), gain, ePerAdu, readNoiseE, fullWellE, offsetAdu, tested: today() }) ? 'Saved. My photo now uses it for sky brightness.' : 'This browser blocks saving, so the result lasts until you close the page.')
        }}>Save this result</button>
      </div>
      <p className="bf-help" role="status">{message}</p>
    </div>
  )
}

export function CameraTab() {
  const [job, setJob] = useState<Job<null>>({ state: 'idle' })
  const [four, setFour] = useState<Four | null>(null)
  const [result, setResult] = useState<CameraReading | string | null>(null)
  const turn = useRef(0)
  const saved = useCameras()
  const busy = job.state === 'busy'
  const measure = async (f: Four, mine: number) => {
    setJob({ state: 'busy', what: 'Measuring the noise' })
    const out = await ask('camera', { flats: [f.files[0], f.files[1]], darks: [f.files[2], f.files[3]], full: f.full })
    if (mine !== turn.current) return
    setResult(typeof out === 'string' ? CAMERA_PROBLEMS[out] : out)
    setJob({ state: 'ready', data: null })
  }
  const run = async (work: (mine: number) => Promise<void>) => {
    const mine = ++turn.current
    try {
      await work(mine)
    } catch (e) {
      if (mine === turn.current) setJob({ state: 'failed', why: why(e) })
    }
  }
  const open = (files: File[]) => run(async (mine) => {
    setResult(null)
    setFour(null)
    if (files.length !== 4) throw new Error(`Choose all four photos together: two bright and two dark. You chose ${files.length}.`)
    const got: { file: File; info: CameraFile }[] = []
    for (const [i, file] of files.entries()) {
      setJob({ state: 'busy', what: `Reading photo ${i + 1} of 4` })
      got.push({ file, info: await ask('level', { file }) })
      if (mine !== turn.current) return
    }
    if (got.some((g) => g.info.white <= 255)) throw new Error('These photos have only 256 steps of brightness, which hides the noise. Use untouched 16-bit FITS or XISF files.')
    got.sort((a, b) => b.info.level - a.info.level)
    const next = { files: got.map((g) => g.file), info: got.map((g) => g.info), full: Math.round(Math.max(...got.map((g) => g.info.white))) }
    setFour(next)
    await measure(next, mine)
  })
  const r = typeof result === 'object' ? result : null
  return (
    <>
      <div className="bf-work pc-work">
        <div>
          <ol className="ph-steps">
            <li><b>Two bright photos.</b> Point at an even light, such as an evenly lit white wall or a blank computer screen. Set the exposure so the histogram peak sits near the middle. Take two alike.</li>
            <li><b>Two dark photos.</b> Put the cap on, choose the shortest exposure and take two. Keep gain, offset and temperature the same.</li>
          </ol>
          <Drop label="Open the four photos" multiple busy={busy} help="Choose all four at once, as untouched FITS or XISF files. The tool sorts out which are bright." onFiles={(f) => void open(f)} />
          <Status job={job} />
          {four && (
            <>
              <div className="bf-scroll ph-four">
                <table className="bf-table">
                  <thead><tr><th scope="col">Photo</th><th scope="col">Used as</th><th scope="col">Average</th></tr></thead>
                  <tbody>{four.info.map((x, i) => <tr key={i}><th scope="row">{x.name}</th><td>{i < 2 ? 'Bright' : 'Dark'}</td><td>{n0(x.level)}</td></tr>)}</tbody>
                </table>
              </div>
              <div className="ph-fields">
                <NumField showLabel="Highest value the camera gives" label="Highest value the camera gives" unit="" min={255} max={65535} value={four.full} onChange={(v) => {
                  if (!v) return
                  const next = { ...four, full: v }
                  setFour(next)
                  void run((mine) => measure(next, mine))
                }} />
              </div>
              <p className="bf-help">65,535 for most astronomy cameras. Some DSLRs stop earlier.</p>
            </>
          )}
        </div>
        <div className="bf-readout" role="status">
          <h3 className="pc-over">Your camera</h3>
          {typeof result === 'string' ? <><p className="ph-verdict">No result</p><p className="bf-headline">{result}</p></> : !r ? <><p className="ph-verdict">Four photos, one minute</p><p className="bf-headline">You learn how much light one count stands for, and how much noise the camera adds to every photo.</p></> : (
            <>
              <p className="bf-delta">{nx(r.readNoiseE, 1)}<span> e⁻ read noise</span></p>
              <p className="bf-headline">Electrons of noise the camera adds to every pixel, whatever the exposure. Lower is better for short photos.</p>
              <dl className="bf-sum">
                <div><dt>Gain</dt><dd>{nx(r.ePerAdu, r.ePerAdu < 0.1 ? 4 : 3)} e⁻ per count</dd></div>
                <div><dt>Offset</dt><dd>{n0(r.offsetAdu)} counts</dd></div>
                <div><dt>Full at</dt><dd>{n0(r.fullWellE)} e⁻</dd></div>
                <div><dt>Dynamic range</dt><dd>{nx(r.stops, 1)} stops</dd></div>
              </dl>
              {four && <Save key={four.info[0].name} reading={r} info={four.info[0]} />}
            </>
          )}
        </div>
      </div>
      {saved.length > 0 && (
        <section className="pc-section" aria-labelledby="saved-h">
          <div className="bf-section-head"><h2 id="saved-h">Saved tests</h2></div>
          <div className="bf-scroll">
            <table className="bf-table">
              <thead><tr><th scope="col">Camera</th><th scope="col">Setting</th><th scope="col">e⁻ per count</th><th scope="col">Read noise, e⁻</th><th scope="col">Full, e⁻</th><th scope="col">Tested</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
              <tbody>{saved.map((c) => <tr key={`${c.camera}|${c.gain}`}><th scope="row">{c.camera}</th><td>{c.gain ?? ''}</td><td>{nx(c.ePerAdu, 3)}</td><td>{nx(c.readNoiseE, 1)}</td><td>{n0(c.fullWellE)}</td><td>{c.tested}</td><td><button type="button" className="bf-link" aria-label={`Remove ${c.camera}${c.gain === null ? '' : `, setting ${c.gain}`}`} onClick={() => removeCamera(c)}>Remove</button></td></tr>)}</tbody>
            </table>
          </div>
          <p className="bf-help">Kept in this browser only.</p>
        </section>
      )}
    </>
  )
}
