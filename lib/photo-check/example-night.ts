// A real evening, measured with this tool: every third or so of 45 photos of the star cluster Messier 37.
// Photos by OriginStack, CC BY 4.0, https://doi.org/10.5281/zenodo.23896484
import type { Frame } from './night'

type Row = [name: string, start: string, stars: number, measured: number, fwhm: number, hfr: number, ecc: number, sky: number, sensorC: number]
const ROWS: Row[] = [
  ['M37 0001', '2025-12-11T19:06:09', 2145, 818, 4.509, 2.429, 0.753, 48.099, 26.5],
  ['M37 0007', '2025-12-11T19:09:12', 2081, 818, 4.772, 2.544, 0.781, 46.865, 26.2],
  ['M37 0012', '2025-12-11T19:11:44', 2150, 850, 4.697, 2.438, 0.681, 45.881, 26.1],
  ['M37 0016', '2025-12-11T19:13:46', 2267, 919, 4.472, 2.364, 0.684, 45.195, 26.1],
  ['M37 0020', '2025-12-11T19:15:48', 2243, 894, 4.603, 2.387, 0.683, 44.192, 26],
  ['M37 0026', '2025-12-11T19:18:51', 2350, 990, 4.437, 2.298, 0.685, 42.781, 25.9],
  ['M37 0033', '2025-12-11T19:22:25', 2164, 867, 4.862, 2.603, 0.766, 41.84, 25.8],
  ['M37 0037', '2025-12-11T19:24:27', 1940, 652, 5.707, 3.076, 0.855, 41.094, 25.8],
  ['M37 0040', '2025-12-11T19:25:58', 2214, 872, 4.905, 2.591, 0.713, 40.633, 25.8],
  ['M37 0045', '2025-12-11T19:28:31', 2353, 968, 4.657, 2.393, 0.634, 40.011, 25.7],
  ['M37 0050', '2025-12-11T19:31:03', 2156, 828, 5.224, 2.687, 0.711, 39.51, 25.6],
  ['M37 0055', '2025-12-11T19:33:36', 2024, 702, 5.747, 3.056, 0.806, 38.888, 25.5],
  ['M37 0060', '2025-12-11T19:36:08', 2357, 991, 4.77, 2.413, 0.609, 38.491, 25.4],
  ['M37 0063', '2025-12-11T19:37:40', 2353, 987, 4.863, 2.487, 0.633, 38.213, 25.4],
]
export const EXAMPLE_NIGHT: Frame[] = ROWS.map(([name, startText, stars, measured, fwhm, hfr, ecc, sky, sensorC]) => ({
  name, width: 3056, height: 2048, stars, measured, fwhm, hfr, ecc, sky,
  facts: { kind: 'light', filter: 'Clear', target: 'Messier 37', startText, start: Date.parse(`${startText}Z`), exposureSec: 30, sensorC },
}))
