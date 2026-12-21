// Loads Aladin Lite (CDS, LGPL-3.0) unmodified from the CDS CDN, once, as a separate library.
// Keeping it out of our bundle keeps the LGPL boundary clean; Aladin's logo must stay visible.
export const ALADIN_VERSION = "3.9.5";
const SRC = `https://aladin.cds.unistra.fr/AladinLite/api/v3/${ALADIN_VERSION}/aladin.js`;

/** Sky surveys for the free planner. Pan-STARRS DR1 (STScI/MAST) is the sharpest but stops at
 *  dec −30°; DSS2 colour covers the whole sky (CC BY-NC-SA: non-commercial use, credit required);
 *  2MASS is the near-infrared alternative. Credits are shown under the viewer. */
export const SURVEYS = {
  panstarrs: {
    id: "CDS/P/PanSTARRS/DR1/color-z-zg-g",
    label: "Pan-STARRS (optical)",
    credit: "Pan-STARRS1 DR1, STScI/MAST",
    minDec: -30,
  },
  dss: {
    id: "CDS/P/DSS2/color",
    label: "DSS2 (optical)",
    credit: "DSS2, STScI/Caltech/AAO/ROE (CC BY-NC-SA)",
    minDec: -90,
  },
  twomass: {
    id: "CDS/P/2MASS/color",
    label: "2MASS (infrared)",
    credit: "2MASS, UMass/IPAC-Caltech, NASA/NSF",
    minDec: -90,
  },
} as const;
export type SurveyKey = keyof typeof SURVEYS;

export function defaultSurvey(decDeg: number): SurveyKey {
  return decDeg >= SURVEYS.panstarrs.minDec + 1 ? "panstarrs" : "dss";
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
