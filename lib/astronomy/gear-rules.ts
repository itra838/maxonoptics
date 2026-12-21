// Deterministic gear rules. Pure: decides WHAT to suggest (as catalog tag queries + advice text);
// the commerce bridge (lib/sky-planner/gear-bridge.ts) resolves tags to products via @/lib/commerce.
import type { OpticsReadout } from './optics'
import type { Hardware, TargetType } from './types'

export type GearRuleId = 'light-pollution-narrowband' | 'bright-moon' | 'dew' | 'sampling' | 'first-scope'

export interface GearRuleHit {
  id: GearRuleId
  title: string
  advice: string
  /** Product tags to look up, in priority order. */
  tags: string[]
  severity: 'info' | 'warn'
}

export interface GearRuleInput {
  bortle: number
  moonIllumination: number
  moonUp: boolean
  dewSpread: number | null
  hardware: Hardware
  optics: OpticsReadout
  targetType: TargetType | null
}

export function evaluateGearRules(i: GearRuleInput): GearRuleHit[] {
  const hits: GearRuleHit[] = []
  const imaging = i.hardware.mode === 'imaging'
  const emissive = i.targetType === 'emission' || i.targetType === 'snr' || i.targetType === 'planetary'

  if (i.bortle >= 6 && emissive) {
    hits.push({
      id: 'light-pollution-narrowband',
      title: `Bortle ${i.bortle} + emission target`,
      advice: imaging || i.hardware.consideringFirstScope
        ? 'A dual-band (Hα + OIII) filter blocks most skyglow so nebulae survive city skies. A filter drawer lets you swap it without refocusing.'
        : 'For visual use, a nebula (UHC/OIII) filter boosts contrast. Dual-band imaging filters are built for color cameras.',
      tags: imaging || i.hardware.consideringFirstScope ? ['dual-band', 'filter-drawer'] : [],
      severity: 'warn',
    })
  }

  if (i.moonIllumination >= 0.5) {
    hits.push({
      id: 'bright-moon',
      title: `Moon ${Math.round(i.moonIllumination * 100)}% lit${i.moonUp ? ' and up' : ''}`,
      advice: 'Broadband galaxies lose contrast tonight. Favor narrowband nebulae, the Moon itself, and planets; a high-frame-rate planetary camera turns this into a lunar and planetary night.',
      tags: imaging ? ['dual-band', 'planetary-camera'] : i.hardware.mode === 'naked-eye' ? ['dobsonian'] : ['planetary-camera'],
      severity: 'info',
    })
  }

  if (i.dewSpread != null && i.dewSpread <= 3) {
    hits.push({
      id: 'dew',
      title: `Dew risk: ${i.dewSpread.toFixed(1)} °C spread`,
      advice: 'Air temperature is within 3 °C of the dew point, so optics will fog. Run a dew heater strap from a reliable power source and fit a dew shield.',
      tags: ['portable-power', 'power-supply'],
      severity: 'warn',
    })
  }

  if (i.optics.kind === 'imaging' && i.optics.sampling !== 'well-sampled') {
    const over = i.optics.sampling === 'oversampled'
    const [lo, hi] = i.optics.idealScale
    hits.push({
      id: 'sampling',
      title: over ? 'Oversampled for tonight’s seeing' : 'Undersampled: stars may look blocky',
      advice: over
        ? `At ${i.optics.scaleArcsecPerPx.toFixed(2)}″/px you're finer than the ${i.optics.seeingFwhm.toFixed(1)}″ seeing can deliver (aim for ${lo.toFixed(1)}–${hi.toFixed(1)}″/px). A 0.7–0.8× focal reducer, 2×2 binning or a larger-pixel camera fixes it.`
        : `At ${i.optics.scaleArcsecPerPx.toFixed(2)}″/px you're coarser than ideal (${lo.toFixed(1)}–${hi.toFixed(1)}″/px). A smaller-pixel camera or longer focal length recovers detail.`,
      tags: over ? ['cooled-camera'] : ['planetary-camera', 'cooled-camera'],
      severity: 'info',
    })
  }

  if (i.hardware.consideringFirstScope) {
    hits.push({
      id: 'first-scope',
      title: 'Choosing a first telescope',
      advice: i.bortle >= 6
        ? 'From bright suburbs a smart telescope live-stacks nebulae and galaxies that a visual scope cannot show; a Dobsonian shines on the Moon, planets and clusters.'
        : 'Under darker skies an 8-inch Dobsonian shows hundreds of these targets by eye; a smart telescope captures color images with almost no setup.',
      tags: i.bortle >= 6 ? ['smart-telescope', 'dobsonian'] : ['dobsonian', 'smart-telescope'],
      severity: 'info',
    })
  }

  return hits
}
