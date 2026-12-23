// Hand-picked "best sellers". The concept store has no sales, so wherever these show, BEST_SELLER_NOTE shows too.
export const BEST_SELLER_NOTE = 'Sample picks. A concept store has no sales to rank yet.'

/** Product handles by collection, best first. */
export const BEST_SELLERS: Record<string, string[]> = {
  telescopes: ['tarnfield-classic-8in-dobsonian', 'velmora-scout-60-smart-telescope', 'velmora-ved-72-f-6-ed-doublet', 'velmora-quad-76-f-4-5-petzval-astrograph', 'velmora-sc-8-schmidt-cassegrain'],
  mounts: ['drexmoor-harmonic-h10', 'drexmoor-eq5-goto-equatorial-mount', 'drexmoor-pocket-tracker-t1', 'drexmoor-harmonic-h15', 'drexmoor-eq6-belt-drive-equatorial-mount'],
  astrophotography: ['quorvane-q571c-pro-cooled-color-camera', 'quorvane-q585c-pro-cooled-color-camera', 'quorvane-q678c-color-planetary-camera', 'quorvane-hub-pro-wireless-controller', 'quorvane-guide-scope-30-f-4'],
  solar: ['osterfell-eclipse-viewers', 'osterfell-ha60-hydrogen-alpha-telescope', 'osterfell-white-light-solar-film', 'osterfell-solar-binoculars-10-42', 'osterfell-herschel-wedge-1-25in'],
  accessories: ['lumenwick-duoband-4-nm-filter', 'velmora-zoom-eyepiece-8-24-mm', 'brackwater-fieldcell-96-wh-power-pack', 'brackwater-red-headlamp', 'velmora-barlow-lens'],
}

/** The homepage row: one familiar pick from each part of the store. */
export const TOP_PICKS = ['tarnfield-classic-8in-dobsonian', 'velmora-scout-60-smart-telescope', 'drexmoor-harmonic-h10', 'quorvane-q585c-pro-cooled-color-camera', 'lumenwick-duoband-4-nm-filter']
