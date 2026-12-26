'use client'
// The Sky Explorer intro. Nothing loads or plays until someone presses play.
import { useEffect, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { clock, INTRO_VIDEO as v } from '@/lib/suite/intro-video'

/** `chapters` adds a list that jumps to each part, and lets a link choose the start: ?t=22, or #play from our own pages. */
export function IntroVideo({ chapters = false }: { chapters?: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)

  const playFrom = (at?: number) => {
    const el = video.current
    if (!el) return
    if (at !== undefined) el.currentTime = at
    // A browser may refuse to start a page's video by itself. The play button is still there then.
    el.play().catch(() => {})
  }

  useEffect(() => {
    if (!chapters) return
    const t = Number(new URLSearchParams(window.location.search).get('t') ?? NaN)
    if (t >= 0 && t < v.seconds) playFrom(t)
    else if (window.location.hash === '#play') playFrom()
  }, [chapters])

  return (
    <>
      <div className="relative overflow-hidden rounded-xl border border-[var(--sp-border-strong)] bg-black">
        <video
          ref={video} controls={started} playsInline preload="none" poster={v.poster} width={v.width} height={v.height}
          className="block aspect-video h-auto w-full" aria-label={`${v.name}. Music, no speech.`} onPlay={() => setStarted(true)}
        >
          <source src={v.small} type="video/mp4" media="(max-width: 700px)" />
          <source src={v.src} type="video/mp4" />
          <a href={v.src}>Download the video</a>
        </video>
        {!started && (
          <button type="button" onClick={() => { video.current?.focus(); playFrom() }} className="group absolute inset-0 grid cursor-pointer place-items-center focus-visible:-outline-offset-4!" aria-label={`Play the intro video, ${v.seconds} seconds`}>
            <PlayDisc />
            <Length />
          </button>
        )}
      </div>
      {chapters && (
        <ol className="mt-6 grid gap-x-8 gap-y-1 sm:grid-cols-2">
          {v.chapters.map((c) => (
            <li key={c.at}>
              <button type="button" onClick={() => { video.current?.scrollIntoView({ block: 'nearest' }); playFrom(c.at) }} className="group -mx-2 grid w-[calc(100%+16px)] cursor-pointer grid-cols-[44px_1fr] rounded-lg px-2 py-2.5 text-left hover:bg-[var(--sp-panel-2)]">
                <span className="sp-num pt-px text-[13px] text-[var(--sp-focus)]">{clock(c.at)}</span>
                <span>
                  <span className="block text-[14.5px] font-semibold">{c.title}</span>
                  <span className="mt-0.5 block text-[13.5px] leading-relaxed text-[var(--sp-text-2)]">{c.text}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

/** The round play mark on a still of the video. Needs a `group` around it. */
export function PlayDisc({ small = false }: { small?: boolean }) {
  return (
    <span aria-hidden className={`grid place-items-center rounded-full bg-[var(--sp-accent)] text-white shadow-[0_8px_30px_rgb(0_0_0_/_0.5)] transition-transform duration-200 ease-[var(--sp-ease-out)] group-hover:scale-105 group-active:scale-95 motion-reduce:transition-none ${small ? 'size-11' : 'size-16'}`}>
      <Play className={`${small ? 'size-4.5' : 'size-6'} translate-x-[6%] fill-current`} strokeWidth={1.5} />
    </span>
  )
}

export function Length() {
  return <span aria-hidden className="sp-num absolute right-2 bottom-2 rounded bg-black/75 px-1.5 py-0.5 text-[11.5px] text-white">{clock(v.seconds)}</span>
}
