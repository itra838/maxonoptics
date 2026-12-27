'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useCatalogue } from '@/components/store/client'
import { Suggestions } from '@/components/suite/Suggestions'
import type { TrainAnalysis } from '@/lib/astronomy/backfocus'
import type { TrainState } from '@/lib/backfocus/catalog'
import { matchStarter } from '@/lib/backfocus/permalink'
import { signed } from '@/lib/backfocus/records'
import { updateTrain } from '@/lib/backfocus/train-store'
import { suggestTrain, trainHasGap } from '@/lib/suggest/backfocus'

export function TrainSuggestions({ state, analysis }: { state: TrainState; analysis: TrainAnalysis }) {
  // Products answer the visitor's own numbers, so an untouched example gets none.
  const example = matchStarter(state) !== null
  const items = useCatalogue(!example && trainHasGap(analysis))
  const list = useMemo(() => (items && !example ? suggestTrain(state, analysis, items) : []), [state, analysis, items, example])
  const [tried, setTried] = useState<{ before: TrainState; after: TrainState; name: string } | null>(null)
  // Undo is offered only while the train is exactly as the suggestion left it.
  const fresh = tried !== null && tried.after === state
  const undo = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (fresh) undo.current?.focus({ preventScroll: true }) }, [fresh])
  return (
    <Suggestions
      list={list}
      action={(s) => s.next && (
        <button type="button" className="bf-btn" onClick={() => {
          setTried({ before: state, after: s.next!, name: s.picks.map((p) => p.title).join(' and ') })
          updateTrain(() => s.next!)
        }}>
          Try it in the train
        </button>
      )}
      note={fresh && (
        <p className="sug-note" role="status">
          <span>{tried.name} {tried.name.includes(' and ') ? 'are' : 'is'} in the train above. Difference: {analysis.deltaMm === null ? 'unknown until every length is filled in' : `${signed(analysis.deltaMm)} mm`}.</span>
          <button ref={undo} type="button" className="sug-link" onClick={() => { updateTrain(() => tried.before); setTried(null) }}>Undo</button>
        </p>
      )}
    />
  )
}
