'use client'
import Link from 'next/link'
import { useMemo } from 'react'
import { useCatalogue } from '@/components/store/client'
import { Suggestions } from '@/components/suite/Suggestions'
import { suggestSky, type SkyInput } from '@/lib/suggest/sky'

/** Follows the selected target, tonight's conditions and the saved gear. */
export function GearPanel({ input, night }: { input: SkyInput; night: 'tonight' | 'that night' }) {
  const items = useCatalogue(true)
  const list = useMemo(() => suggestSky(input, items ?? []), [input, items])
  return (
    <div data-tour="gear" className="sp-panel">
      <Suggestions list={list} heading={`What would help ${night}`} empty={input.bortle >= 7 ? 'No gear to add. Your bright sky is the limit here: a darker site helps most.' : 'Nothing to add. Your setup suits this target.'}
        action={(s) => (s.id === 'sky-first' ? <Link href="/choose" className="sug-link">Answer four questions to compare more</Link> : null)} />
    </div>
  )
}
