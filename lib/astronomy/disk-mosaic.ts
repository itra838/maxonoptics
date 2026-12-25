// How many overlapping pictures cover the whole Moon or Sun. Panels that would show only sky are left out.
export interface DiskPanel {
  /** centre, in the units of the diameter */
  x: number
  y: number
  col: number
  row: number
}
export interface DiskMosaic {
  cols: number
  rows: number
  panels: DiskPanel[]
}

/** Room left around the disk, as a share of its width: mounts drift, and the edge must be in. */
const MARGIN = 0.06
/** Width to cover, as a multiple of the disk's own. */
export const DISK_SPAN = 1 + MARGIN

export function diskMosaic(diameter: number, w: number, h: number, overlap: number): DiskMosaic {
  const span = diameter * DISK_SPAN
  const count = (f: number) => (span <= f ? 1 : Math.ceil((span - f) / (f * (1 - overlap)) - 1e-9) + 1)
  const [cols, rows] = [count(w), count(h)]
  if (!(cols * rows <= 5000)) return { cols, rows, panels: [] }
  // Spread the panels evenly over the disk, which only makes the overlap a little larger.
  const step = (n: number, f: number) => (n === 1 ? 0 : (span - f) / (n - 1))
  const [sx, sy] = [step(cols, w), step(rows, h)]
  const r = (diameter / 2) * (1 + MARGIN / 2)
  const panels: DiskPanel[] = []
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const x = (col - (cols - 1) / 2) * sx
      const y = (row - (rows - 1) / 2) * sy
      // The panel's nearest point to the middle of the disk.
      const near = Math.hypot(Math.max(0, Math.abs(x) - w / 2), Math.max(0, Math.abs(y) - h / 2))
      if (near < r) panels.push({ x, y, col: col + 1, row: row + 1 })
    }
  return { cols, rows, panels }
}
