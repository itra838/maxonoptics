// A small, true picture of each free tool: a capture of the sky view, and the answers the others give for their first example.
import type { ToolId } from '@/lib/store/site'

export function ToolArt({ id }: { id: ToolId }) {
  if (id === 'sky') {
    // eslint-disable-next-line @next/next/no-img-element -- the static build has no image optimizer
    return <img src="/figures/sky-explorer.webp" alt="Sky Explorer showing Orion, Sirius and Canis Major above the southern horizon" width={1180} height={585} loading="lazy" decoding="async" />
  }
  if (id === 'backfocus') {
    return (
      <svg viewBox="0 0 320 180" role="img" aria-label="Example result: 0.68 mm too short" className="size-full">
        <g fill="none" stroke="#5b7fd6" strokeWidth="1.5"><rect x="24" y="34" width="62" height="56" fill="#13224c" /><rect x="86" y="40" width="44" height="44" fill="#13224c" /><rect x="130" y="40" width="66" height="44" fill="#13224c" /><rect x="203" y="30" width="78" height="64" rx="4" fill="#13224c" /></g>
        <rect x="196" y="40" width="7" height="44" fill="#f3c36b" />
        <path d="M24 108H281M24 103V113M281 103V113" stroke="#b9c4de" strokeWidth="1.5" fill="none" />
        <text x="24" y="150" fill="#fff" fontSize="30" fontWeight="700" letterSpacing="-1">0.68 mm short</text>
      </svg>
    )
  }
  if (id === 'weather') {
    return (
      <svg viewBox="0 0 320 180" role="img" aria-label="Example night: 62% cloud forecast, mostly clear seen" className="size-full">
        <text x="24" y="38" fill="#b9c4de" fontSize="14">Forecast: 62% cloud</text>
        <path d="M24 77H296" stroke="#5b7fd6" strokeWidth="1.5" />
        <rect x="51.2" y="66" width="81.6" height="22" fill="#5b7fd6" />
        <rect x="190.6" y="56" width="4" height="42" fill="#f3c36b" />
        <text x="24" y="116" fill="#b9c4de" fontSize="14">You saw: mostly clear</text>
        <text x="24" y="152" fill="#fff" fontSize="30" fontWeight="700" letterSpacing="-1">Too gloomy</text>
      </svg>
    )
  }
  if (id === 'photo') {
    // Star widths across the example photo, in pixels, drawn three times wider than their differences.
    const widths = [5.5, 4.6, 3.9, 5.3, 4.6, 4, 5, 4.3, 3.7]
    return (
      <svg viewBox="0 0 320 180" role="img" aria-label="Example result: stars at the top left are 49% wider than at the bottom right" className="size-full">
        <rect x="24" y="22" width="144" height="96" fill="#13224c" stroke="#5b7fd6" strokeWidth="1.5" />
        {widths.map((w, i) => <circle key={i} cx={48 + (i % 3) * 48} cy={38 + Math.floor(i / 3) * 32} r={3 + (w - 3.7) * 4} fill={i ? '#b9c4de' : '#f3c36b'} />)}
        <text x="186" y="56" fill="#b9c4de" fontSize="14">Top left</text>
        <text x="186" y="88" fill="#fff" fontSize="30" fontWeight="700" letterSpacing="-1">49%</text>
        <text x="186" y="110" fill="#b9c4de" fontSize="14">wider stars</text>
        <text x="24" y="156" fill="#fff" fontSize="30" fontWeight="700" letterSpacing="-1">Tilted camera?</text>
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 320 180" role="img" aria-label="Example result: a battery labeled 80 Ah holds 21.3 Ah at 12 volts" className="size-full">
      <text x="24" y="38" fill="#b9c4de" fontSize="14">The label says 80 Ah</text>
      <path d="M24 58H296" stroke="#5b7fd6" strokeWidth="20" strokeDasharray="3 4" fill="none" />
      <text x="24" y="100" fill="#b9c4de" fontSize="14">At 12 V it holds</text>
      <rect x="24" y="110" width="72.4" height="20" fill="#f3c36b" />
      <text x="108" y="131" fill="#fff" fontSize="30" fontWeight="700" letterSpacing="-1">21.3 Ah</text>
    </svg>
  )
}
