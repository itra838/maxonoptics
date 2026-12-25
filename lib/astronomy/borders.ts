// Constellation borders for the sky map, loaded when the layer is switched on.
// d3-celestial (BSD 3-Clause), prepared by scripts/astronomy/build-borders.mjs.

/** Each line is flat: ra (hours), dec (degrees), ra, dec, … J2000. */
export type BorderLines = readonly (readonly number[])[]

let loading: Promise<BorderLines | null> | null = null

export function loadBorders(): Promise<BorderLines | null> {
  loading ??= fetch('/data/constellation-borders.json')
    .then((r) => (r.ok ? (r.json() as Promise<{ lines: BorderLines }>) : null))
    .then((j) => j?.lines ?? null)
    .catch(() => null)
    .then((l) => {
      if (!l) loading = null
      return l
    })
  return loading
}
