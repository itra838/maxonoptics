# MaxonOptics

A telescope and astronomy store project, and the home of the **Maxon Astronomy Suite**: free tools for planning a night of observing or astrophotography. Built with Next.js and TypeScript.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.18 or newer and [Git](https://git-scm.com). No accounts or API keys are needed.

```bash
git clone https://github.com/itra838/maxonoptics.git
cd maxonoptics
npm install
npm run dev
```

Then open **http://localhost:3000** for the store, or **http://localhost:3000/tools** for the tools. If port 3000 is busy, use `npm run dev -- -p 3001` and port 3001 instead.

The storefront is a concept: its products and reviews are invented samples, and it takes no orders. An internet connection is needed for forecasts, place search, sky images and object summaries.

## The tools

| Tool | Address | Status |
| --- | --- | --- |
| Sky Explorer: tonight's sky, nearly 15,000 deep-sky objects (OpenNGC and four nebula lists), targets matched to your gear, framing and mosaics for any object on a zoomable whole-sky photo, planets close up with Barlow and crop options, session planning, exposure times, projects over several nights, several telescopes and places | `/tools/sky-planner` | Ready |
| Backfocus & Optical-Train Reference: spacing from corrector to sensor | `/tools/backfocus` | Ready |
| 12V Power & Cold-Derating Sanity Check: what a battery label holds at 12 V, in the cold | `/tools/power-check` | Ready |
| Weather Bias & Session Scorecard: what was forecast against what you saw, night by night | `/tools/weather-scorecard` | Ready |
| Check My Photo: star size, focus, tilt and spacing from a FITS, XISF, PNG or JPG photo, a whole night compared, focus mask, mirror alignment, camera noise. Photos stay on the device | `/tools/photo-check` | Ready |

Where a tool finds a gap, such as a battery that runs out early or a train that is too short, it shows what would close it: a free step first, then a store product whose listed specs fit. The rules are in `lib/suggest`. They stay silent when nothing is wrong, and each suggestion can be hidden.

Some backfocus figures come from retailer listings or forum reports and are marked `[UNVERIFIED]` in the tool. Measure your own parts before relying on them.

## Other commands

| Command | What it does |
| --- | --- |
| `npm run build`, then `npm start` | Production build, then run it |
| `npm test` | Run the tests |
| `npm run typecheck` | Check the types (run `npm run dev` or `npm run build` once first) |
| `npm run lint` | Lint the code |

## Put it on Cloudflare

The site runs on the free Cloudflare Workers plan: the pages are static files and a small Worker answers the weather, place search and Wikipedia look-ups.

```bash
npx wrangler login
npm run deploy:cloudflare
```

`npm run preview:cloudflare` runs the same build on your computer.

To publish every push to `main` by itself, connect the repository to the Worker in Cloudflare under Settings > Builds, with `npm run build:cloudflare` as the build command and `npx wrangler deploy` as the deploy command.

Pages are built with the products as they are in Shopify at that moment. Once an hour the Worker checks whether anything changed there and, if so, asks Cloudflare to build again. For that, create a deploy hook for `main` under Settings > Builds > Deploy hooks and save its address on the Worker as a secret named `DEPLOY_HOOK_URL`. Without it nothing is rebuilt. The product page itself always asks Shopify for the current price and stock.

## Data and image credits

These belong to their owners and keep their own terms.

- **Stars and constellations:** [d3-celestial](https://github.com/ofrohn/d3-celestial), © 2015 Olaf Frohn, BSD 3-Clause. The licence is in [data/astronomy/LICENSE-d3-celestial.txt](data/astronomy/LICENSE-d3-celestial.txt).
- **Faint stars (magnitude 6.5 to 11):** ESA's Hipparcos and Tycho-2 catalogues, as compiled in [Big Sky](https://github.com/steveberardi/bigsky) (MIT) by Steve Berardi, stored in `public/stars/`.
- **Sky viewer:** [Aladin Lite](https://aladin.cds.unistra.fr/AladinLite/) by CDS, Strasbourg, LGPL-3.0, loaded unmodified from the CDS servers. Its logo must stay visible.
- **Sky surveys:** the Digitized Sky Survey (DSS2: STScI/NASA, from Palomar and UK Schmidt Telescope plates, colored by CDS; [CC BY-NC-SA 4.0, non-commercial](https://archive.stsci.edu/dss/copyright.html); one switch in `lib/sky-planner/aladin.ts` turns it off), Pan-STARRS1 DR1 (STScI/MAST) and 2MASS (UMass/IPAC-Caltech, NASA/NSF). The images are streamed from CDS and are not stored in this repository.
- **Object summaries and images:** [Wikipedia](https://en.wikipedia.org). Text is CC BY-SA; each image has its own licence on its file page.
- **Example photos in Check My Photo:** Messier 37 by [OriginStack](https://doi.org/10.5281/zenodo.23896484), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), saved with fewer brightness steps. The focus mask and mirror examples were computed for this project.
- **Reading photo files:** [fitsjs-ng](https://github.com/ElementAstro/fitsjs-ng), [fast-png](https://github.com/image-js/fast-png), [fflate](https://github.com/101arrowz/fflate), [fzstd](https://github.com/101arrowz/fzstd) and [lz4js](https://github.com/Benzinga/lz4js), MIT or ISC.
- **Weather and place search:** [Open-Meteo](https://open-meteo.com) (data CC BY 4.0; the free service is for non-commercial use), [7Timer!](https://www.7timer.info) and [Zippopotam.us](https://www.zippopotam.us).
- **Comets and asteroids:** NASA/JPL [Small-Body Database](https://ssd.jpl.nasa.gov/tools/sbdb_query.html), refreshed once a day by the server. A saved copy is in `data/astronomy/small-bodies.json`.
- **Asteroid pictures:** 36 cut out of [ESO’s poster of 42 asteroids](https://www.eso.org/public/images/eso2114a/) (ESO/M. Kornmesser/Vernazza et al./MISTRAL algorithm (ONERA/CNRS), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)); the rest drawn by `scripts/astronomy/build-asteroid-photos.py` from shape models in [DAMIT](https://damit.cuni.cz) (CC BY 4.0).
- **Comet photos:** the [Zwicky Transient Facility](https://irsa.ipac.caltech.edu/Missions/ztf.html), via the NASA/IPAC Infrared Science Archive, [free to use](https://irsa.ipac.caltech.edu/data_use_terms.html), lined up on each comet by `scripts/astronomy/build-comet-photos.py`. The expected size of glow and tail starts from Andreas Kammerer’s formula as published by [Project Pluto](https://www.projectpluto.com/update7b.htm).
- **Sun, space station and Hubble pictures:** NASA.
- **Satellite orbits:** [CelesTrak](https://celestrak.org) (Dr. T.S. Kelso). CelesTrak publishes no clear terms for reuse. Orbits are followed with [satellite.js](https://github.com/shashwatak/satellite-js), MIT.
- **Sun, Moon and planet positions:** [Astronomy Engine](https://github.com/cosinekitty/astronomy), MIT.

Product and brand names belong to their owners.
