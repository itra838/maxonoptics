'use client'
// The paper version of the list: black on white, only visible when printing (see sky-planner.css).
import { createPortal } from 'react-dom'
import { DARK_ENOUGH, type NightTimeline } from '@/lib/astronomy/night-plan'
import { formatDate, formatTime } from '@/lib/astronomy/time'
import { angleText, decText, pointings, raText } from '@/lib/sky-planner/export-plan'
import { fmtAngle } from '@/lib/astronomy/framing'
import { filterName } from '@/lib/sky-planner/session'
import type { SavedTarget } from '@/lib/sky-planner/target-list'

export function NightPrint({ plan, items, tz, place, gear, moonIllum }: { plan: NightTimeline; items: readonly SavedTarget[]; tz: string; place: string; gear: string; moonIllum: number }) {
  return createPortal(
    <div className="sp-print-sheet">
      <h1>Observing plan: {formatDate(plan.darkStart, tz)}</h1>
      <p>
        {place} · {gear} · {Math.min(...plan.sunAlt) > DARK_ENOUGH ? 'it doesn’t get dark on this night' : `dark ${formatTime(plan.darkStart, tz)} to ${formatTime(plan.darkEnd, tz)}`} · Moon {Math.round(moonIllum * 100)}% lit
      </p>
      {items.map((t, i) => {
        const r = plan.rows.find((x) => x.uid === t.uid)
        const at = pointings(t)
        return (
          <section key={t.uid}>
            <h2>
              ☐ {i + 1}. {t.name} {r?.start && r.end ? <span>{formatTime(r.start, tz)} to {formatTime(r.end, tz)}</span> : <span>no time slot</span>}
            </h2>
            <p>
              {[
                t.ra != null && t.dec != null ? `RA ${raText(t.ra)}, Dec ${decText(t.dec)} (J2000${t.placedFor ? `, only for ${t.placedFor}` : ''})` : 'Moves from night to night: use your mount’s own list',
                t.frame && `${t.frame.label}, ${fmtAngle(t.frame.w)}${t.frame.circular ? ' field' : ` × ${fmtAngle(t.frame.h)}, camera angle ${t.pa}°`}`,
                r?.flip && r.transit && `meridian flip ${formatTime(r.transit, tz)}`,
                r?.peak && `highest ${Math.round(r.peak.alt)}° at ${formatTime(r.peak.t, tz)}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {t.shots.length > 0 && <p>☐ {t.shots.map((s) => `${s.count} × ${s.sec} s${filterName(s.filter) && ` ${filterName(s.filter)}`}`).join('   ☐ ')}{t.mosaic ? ' (each panel)' : ''}</p>}
            {at.length > 1 && (
              <table>
                <thead><tr><th>Panel</th><th>RA</th><th>Dec</th><th>Angle</th></tr></thead>
                <tbody>
                  {at.map((p, k) => (
                    <tr key={k}><td>☐ {k + 1}</td><td>{raText(p.ra / 15)}</td><td>{decText(p.dec)}</td><td>{angleText(p.pa, 1)}°</td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {t.note && <p>Note: {t.note}</p>}
          </section>
        )
      })}
      <p className="sp-print-foot">Made with Maxon Sky Explorer. Times are for {place}.</p>
    </div>,
    document.body,
  )
}
