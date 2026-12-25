// Loads Aladin Lite (CDS, LGPL-3.0) unmodified from the CDS CDN, once, as a separate library.
// Keeping it out of our bundle keeps the LGPL boundary clean; Aladin's logo must stay visible.
export const ALADIN_VERSION = "3.9.5";
const SRC = `https://aladin.cds.unistra.fr/AladinLite/api/v3/${ALADIN_VERSION}/aladin.js`;

/**
 * Sky surveys for the planner, compared side by side on 2026-12-25 (Andromeda, Orion, North America,
 * Eagle, galaxies, clusters; also ZTF, SDSS, NSNS, Mellinger and Gaia maps, which were worse, patchy
 * or non-commercial too).
 *
 * Pan-STARRS DR1 is the sharpest, but its processing removes smooth light: large galaxies and nebulae
 * come out as torn outlines or vanish. DSS2 is the only one that shows them, and the only optical one
 * for the far south. arti approved it (2026-12-25) for where nothing else is as good.
 *
 * LICENCE: DSS2 is CC BY-NC-SA 4.0, non-commercial (https://archive.stsci.edu/dss/copyright.html).
 * To stop using it, set DSS2_ON to false: Pan-STARRS and 2MASS then cover everything again.
 */
export const DSS2_ON: boolean = true;

export const SURVEYS = {
  dss: {
    id: "CDS/P/DSS2/color",
    label: "DSS2",
    credit:
      "Digitized Sky Survey (STScI/NASA, from Palomar and UK Schmidt Telescope plates), colored by CDS, CC BY-NC-SA 4.0",
    minDec: -90,
  },
  panstarrs: {
    id: "CDS/P/PanSTARRS/DR1/color-z-zg-g",
    label: "Pan-STARRS",
    credit: "Pan-STARRS1 DR1, STScI/MAST",
    minDec: -30,
  },
  twomass: {
    id: "CDS/P/2MASS/color",
    label: "2MASS (infrared)",
    credit: "2MASS, UMass/IPAC-Caltech, NASA/NSF",
    minDec: -90,
  },
} as const;
export type SurveyKey = keyof typeof SURVEYS;

/** Surveys to offer at a declination. */
export const surveysAt = (decDeg: number): SurveyKey[] =>
  (Object.keys(SURVEYS) as SurveyKey[]).filter(
    (k) => decDeg >= SURVEYS[k].minDec && (k !== "dss" || DSS2_ON),
  );

/** Types whose light is stars or a small bright disk, which Pan-STARRS shows as well or better. */
const CRISP = new Set(["open-cluster", "globular", "planetary", "double-star", "planet", "moon"]);

/**
 * The survey to open with: Pan-STARRS where it is as good or better (planetary nebulae, and close-ups of
 * stars, small clusters and small galaxies), DSS2 for large glowing things, wide fields and the far south.
 * Pan-STARRS overloads on bright points: small planetary nebulae and double stars then come out as
 * black and orange blots, so those get DSS2, where they are simply white.
 */
export function defaultSurvey(
  decDeg: number,
  target: { type?: string | null; sizeDeg: number; frameDeg: number; mag?: number | null },
): SurveyKey {
  const north = decDeg >= SURVEYS.panstarrs.minDec + 1;
  if (!DSS2_ON) return north ? "panstarrs" : "twomass";
  const { type, sizeDeg, frameDeg, mag } = target;
  const bright = mag != null && ((type === "planetary" && mag < 10.7 && sizeDeg < 1 / 60) || (type === "double-star" && mag < 12));
  const crisp = !type || CRISP.has(type) ? sizeDeg <= 1 : type === "galaxy" && sizeDeg <= 0.1;
  // Seen from further out, Pan-STARRS turns every faint star into bright grain and a cluster drowns in it.
  const near = frameDeg <= (type === "planetary" ? 3 : 0.3);
  return north && near && crisp && !bright ? "panstarrs" : "dss";
}

/* Minimal typings for the parts of the Aladin Lite v3 API we use. */
export interface AladinShape {
  readonly _brand?: "shape";
}
export interface AladinOverlay {
  add(shape: AladinShape | AladinShape[]): void;
  removeAll(): void;
}
export interface AladinCatalog {
  addSources(s: unknown[]): void;
  removeAll(): void;
}
export interface AladinInstance {
  setFoV(deg: number): void;
  /** view scale: 1 when the whole globe just fits the width */
  setZoomFactor(z: number): void;
  getZoomFactor(): number;
  getFov(): [number, number];
  gotoRaDec(ra: number, dec: number): void;
  setBaseImageLayer(id: string): void;
  increaseZoom(): void;
  decreaseZoom(): void;
  addOverlay(o: AladinOverlay): void;
  addCatalog(c: AladinCatalog): void;
  toggleFullscreen?(): void;
}
export interface AladinApi {
  init: Promise<void>;
  aladin(el: HTMLElement, opts: Record<string, unknown>): AladinInstance;
  graphicOverlay(opts: Record<string, unknown>): AladinOverlay;
  polygon(
    radec: [number, number][],
    opts?: Record<string, unknown>,
  ): AladinShape;
  circle(
    ra: number,
    dec: number,
    radiusDeg: number,
    opts?: Record<string, unknown>,
  ): AladinShape;
  catalog(opts: Record<string, unknown>): AladinCatalog;
  source(ra: number, dec: number, data?: Record<string, unknown>): unknown;
}

let loading: Promise<AladinApi> | null = null;

export function loadAladin(): Promise<AladinApi> {
  if (loading) return loading;
  loading = new Promise<AladinApi>((resolve, reject) => {
    const g = globalThis as unknown as { A?: AladinApi };
    const ready = () =>
      g.A
        ? g.A.init.then(() => resolve(g.A as AladinApi), reject)
        : reject(new Error("Aladin Lite did not load"));
    if (g.A) return ready();
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.onload = ready;
    s.onerror = () =>
      reject(new Error("Could not reach the sky survey service"));
    document.head.appendChild(s);
  }).catch((e) => {
    loading = null; // allow a retry
    throw e;
  });
  return loading;
}
