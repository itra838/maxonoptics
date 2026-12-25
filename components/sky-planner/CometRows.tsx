'use client'
// Comets and bright asteroids under the planets in the target list, brightest first.
import { useMemo } from 'react'
import type { Observer } from 'astronomy-engine'
import { compassText } from '@/lib/astronomy/star-hop'
import { smallVisitors } from '@/lib/astronomy/visitors'
import { useSmallBodies } from './use-small-bodies'

export function CometRows({ time, obs, reach, onOpen }: { time: Date; obs: Observer; reach: number; onOpen: (id: string) => void }) {
  const data = useSmallBodies()
  const list = useMemo(() => (data ? smallVisitors(data.bodies, time, obs, reach).filter((v) => v.alt > 0) : []), [data, time, obs, reach])
  return (
    <li>
      <h3 className="px-2.5 pt-3 pb-1 text-[12.5px] font-semibold">Comets and asteroids up now</h3>
      {list.length ? (
        <ul>
          {list.map((v) => (
            <li key={v.id}>
              <button type="button" onClick={() => onOpen(v.id)} onDoubleClick={(e) => e.stopPropagation()} className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--sp-panel-2)]">
                <span className="min-w-0">
                  <span className="block text-[14px] font-medium">{v.name}</span>
                  <span className="sp-num block text-[12px] text-[var(--sp-text-2)]">{v.kind === 'comet' ? 'Comet' : 'Asteroid'} · {Math.round(v.alt)}° up in the {compassText(v.az)}</span>
                </span>
                <span className="sp-num shrink-0 text-[13px] text-[var(--sp-text-2)]">mag {v.mag?.toFixed(1)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-2.5 pb-3 text-[12.5px] text-[var(--sp-text-3)]">{data === undefined ? 'Loading…' : data === null ? 'The list can’t be loaded right now.' : 'None your gear can reach at this time.'}</p>
      )}
    </li>
  )
}
