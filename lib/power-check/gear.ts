// What a rig draws at 12 V. Figures from makers where they publish one; the rest are marked as estimates.
import type { Load } from './engine'

export interface GearItem {
  id: string
  name: string
  baseW: number
  maxW: number
  /** Short bursts above maxW, such as a mount slewing */
  peakW?: number
  /** Name of the setting that varies the draw; null when it does not vary */
  dial: string | null
  dialHelp?: string
  evidence: 'maker' | 'estimate'
  source: string
  url?: string
}

const DEW = 'Dew-Not straps draw about 0.48 W per inch of strap (listings from 4.5 in to the 16 in telescope size). Strap length here follows a typical tube.'
const DEW_URL = 'https://www.highpointscientific.com/dew-not-16-dew-heater-strip-dn015'
const strap = (id: string, name: string, inches: number): GearItem => ({
  id, name, baseW: 0, maxW: Math.round(inches * 0.48 * 10) / 10, dial: 'Heater power', dialHelp: 'The setting on your dew controller. Without a controller it is 100%.', evidence: 'estimate', source: DEW, url: DEW_URL,
})

export const GEAR: GearItem[] = [
  { id: 'mount-harmonic', name: 'Harmonic mount, tracking', baseW: 8.4, maxW: 8.4, peakW: 14.4, dial: null, evidence: 'maker', source: 'ZWO AM5 manual: 0.7 A tracking, 1.2 A slewing, at 12 V', url: 'https://astronomics.com/cdn/shop/files/AM5_Manual.pdf' },
  { id: 'mount-eq6', name: 'Large geared mount, tracking', baseW: 11, maxW: 11, peakW: 44, dial: null, evidence: 'estimate', source: 'One owner measured 11 W tracking on an EQ6 Pro. The EQ6-R manual asks for a supply of 4 A at 11 V, used here as the peak', url: 'https://astronomics.com/cdn/shop/files/EQ6-R_manual.pdf' },
  { id: 'camera-cooled', name: 'Cooled camera', baseW: 4.7, maxW: 36, dial: 'Cooler power', dialHelp: 'Your capture software shows this. 100% is the worst case; a cold night needs less.', evidence: 'maker', source: 'ZWO ASI2600 Pro manual: 4.7 W without cooling, 3 A at 12 V at most', url: 'https://i.zwoastro.com/wp-content/uploads/2024/07/3d6d8c03e5a8f79c22098e78edcfe5a3.pdf' },
  { id: 'camera-window', name: 'Camera window heater', baseW: 5, maxW: 5, dial: null, evidence: 'maker', source: 'ZWO ASI2600 Pro manual: around 5 W', url: 'https://i.zwoastro.com/wp-content/uploads/2024/07/3d6d8c03e5a8f79c22098e78edcfe5a3.pdf' },
  strap('dew-guide', 'Dew strap, guide scope', 6.5),
  strap('dew-4', 'Dew strap, 4 in telescope', 15),
  strap('dew-6', 'Dew strap, 6 in telescope', 22),
  strap('dew-8', 'Dew strap, 8 in telescope', 29),
  strap('dew-11', 'Dew strap, 11 in telescope', 41),
  { id: 'computer-small', name: 'Small imaging controller', baseW: 8, maxW: 8, dial: null, evidence: 'estimate', source: 'A Raspberry Pi 4 board under full load takes 1.25 A at 5 V. This adds the loss of stepping 12 V down to 5 V', url: 'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html' },
  { id: 'computer-mini', name: 'Mini PC', baseW: 15, maxW: 15, dial: null, evidence: 'estimate', source: 'This tool’s own allowance. Models differ widely, so measure yours' },
  { id: 'computer-laptop', name: 'Laptop', baseW: 45, maxW: 45, dial: null, evidence: 'estimate', source: 'This tool’s own allowance for a laptop with its screen on. Models differ widely, so measure yours' },
  { id: 'usb', name: 'USB guide camera or focuser', baseW: 5.6, maxW: 5.6, dial: null, evidence: 'estimate', source: 'The most a USB 3.0 port supplies, 0.9 A at 5 V, plus conversion loss. Most devices take less' },
]
export const CUSTOM_GEAR = 'custom'
export const findGear = (id: string) => GEAR.find((g) => g.id === id)

export interface RigItem {
  uid: string
  item: string
  dutyPct: number
  /** Replaces the listed full-power figure */
  watts?: number
}

/** A measured wattage replaces the whole listed range, because it already says what the device takes. */
export function toLoad(r: RigItem): Load & { peakW?: number } {
  const g = findGear(r.item)
  if (r.watts !== undefined || !g) return { baseW: r.watts ?? 0, maxW: r.watts ?? 0, dutyPct: 100, qty: 1, peakW: g?.peakW }
  return { baseW: g.baseW, maxW: g.maxW, dutyPct: g.dial ? r.dutyPct : 100, qty: 1, peakW: g.peakW }
}
