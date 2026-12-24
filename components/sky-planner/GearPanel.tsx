'use client'
import { useMemo } from 'react'
import { useCatalogue } from '@/components/store/client'
import { Suggestions } from '@/components/suite/Suggestions'
import { suggestSky, type SkyInput } from '@/lib/suggest/sky'

/** Follows the selected target, tonight's conditions and the saved gear. */
export function GearPanel({ input }: { input: SkyInput }) {
  const items = useCatalogue(true)
  const list = useMemo(() => suggestSky(input, items ?? []), [input, items])
  return (
    <div data-tour="gear" className="sp-panel">
      <Suggestions list={list} heading="What would help tonight" empty="Nothing to add. Your setup suits tonight’s sky and this target." />
    </div>
  )
}
