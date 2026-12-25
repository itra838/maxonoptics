'use client'
// Which night is being planned: a day back, a day on, or any date, without going through the setup again.
import { useRef } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { dateKeyIn, eveningNoon, formatDate, formatTime, zonedToUtc } from '@/lib/astronomy/time'

const DAY = 86400000

export interface NightChoice {
  /** local noon that starts the real tonight */
  tonight: Date
  /** plan the night that starts at this local noon; the target and everything else stays */
  onNight: (noon: Date) => void
}

export function NightPicker({ viewingTime, tz, tonight, onNight, showTime = true, className = '' }: NightChoice & { viewingTime: Date; tz: string; showTime?: boolean; className?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const noon = eveningNoon(viewingTime, tz)
  const key = dateKeyIn(noon, tz)
  const first = dateKeyIn(tonight, tz)
  const at = (k: string) => {
    const [year, month, day] = k.split('-').map(Number)
    return zonedToUtc({ year, month, day, hour: 12, minute: 0 }, tz)
  }
  // Half a day off a day's step keeps the right date over a change to or from summer time.
  const step = (by: number) => onNight(at(dateKeyIn(new Date(noon.getTime() + by * DAY), tz)))
  return (
    <div className={`sp-num flex items-center text-[12px] whitespace-nowrap ${className}`} role="group" aria-label="Night to plan">
      <button type="button" className="sp-btn sp-btn-ghost sp-btn-sm px-1.5" aria-label="The night before" disabled={key <= first} onClick={() => step(-1)}>
        <ChevronLeft className="size-3.5" aria-hidden />
      </button>
      <span className="relative flex min-h-8 items-center gap-1.5 px-1 pointer-coarse:min-h-11">
        <CalendarDays className="size-3.5 text-[var(--sp-text-3)]" aria-hidden />
        <span className="font-medium text-[var(--sp-text)]">{formatDate(showTime ? viewingTime : noon, tz)}</span>
        {showTime && <span className="text-[var(--sp-text-2)]">· {formatTime(viewingTime, tz)}</span>}
        <input
          ref={input}
          type="date"
          aria-label="Choose another night"
          title="Choose another night"
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          value={key}
          min={first}
          onClick={() => {
            // Without this only the small calendar mark of the field opens it.
            try {
              input.current?.showPicker()
            } catch {}
          }}
          onChange={(e) => /^20\d\d-\d\d-\d\d$/.test(e.target.value) && e.target.value >= first && onNight(at(e.target.value))}
        />
      </span>
      <button type="button" className="sp-btn sp-btn-ghost sp-btn-sm px-1.5" aria-label="The night after" onClick={() => step(1)}>
        <ChevronRight className="size-3.5" aria-hidden />
      </button>
      {key !== first && (
        <button type="button" className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => onNight(tonight)}>
          Tonight
        </button>
      )}
    </div>
  )
}
