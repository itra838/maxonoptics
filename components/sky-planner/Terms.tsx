// Plain-language explanations of the numbers on a panel, folded away until someone asks for them.
import type { ReactNode } from 'react'

export type Term = readonly [name: string, text: ReactNode]

export function Terms({ title = 'What do these numbers mean?', items, className = 'mt-3' }: { title?: string; items: readonly Term[]; className?: string }) {
  if (!items.length) return null
  return (
    <details data-terms className={`${className} text-[12.5px]`}>
      <summary className="cursor-pointer text-[var(--sp-text-2)] pointer-coarse:py-1.5">{title}</summary>
      <dl className="mt-1.5 max-w-[80ch] space-y-2 leading-snug text-pretty">
        {items.map(([name, text]) => (
          <div key={name}>
            <dt className="font-medium text-[var(--sp-text)]">{name}</dt>
            <dd className="text-[var(--sp-text-2)]">{text}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
