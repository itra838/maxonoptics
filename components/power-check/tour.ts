import type { ToolTourConfig } from '@/components/suite/ToolTour'

export const TOUR: ToolTourConfig = {
  key: 'maxon.powerCheck.tour.v1',
  steps: [
    { anchor: 'label', title: 'Start with the label', body: 'Pick the chemistry, then copy the capacity and the voltage printed beside it. If the case also shows Wh, enter that too and the tool checks one against the other.', try: { hint: 'Try it: choose another example or change a figure.' } },
    { anchor: 'truth', title: 'The number that matters', body: 'This is the same energy counted at 12 V, where your gear runs. A big mAh figure usually counts at one small cell, so it shrinks here.' },
    { anchor: 'ladder', title: 'Follow the energy', body: 'Each bar takes away one loss: the cold, the part you keep in reserve, and making 12 V. Compare the last battery bar with what your night needs.' },
    { anchor: 'night', title: 'Set your night', body: 'Use the temperature of the battery, not the air. A pack kept in an insulated box stays warmer and gives more.', try: { hint: 'Try it: drag the battery temperature down.' } },
    { anchor: 'gear', title: 'List your gear', body: 'Add or remove devices. Lower the cooler and heater sliders to match your own settings, or type a wattage you measured. Every listed figure names its source.', try: { hint: 'Try it: lower the cooler power.' } },
    { anchor: 'runtime', title: 'Will it last?', body: 'The runtime, what is missing, and the smallest label that would cover the night. Checks below it point out weak spots. If the night falls short, ways to close the gap follow, free ones included.' },
    { anchor: 'assumptions', title: 'Change the assumptions', body: 'The defaults are cautious. Set your own reserve, the age of the battery, and the limit of its 12 V output.' },
    { anchor: 'charge', title: 'Check before you charge', body: 'Set the battery’s temperature at charging time. Lithium batteries can be damaged for good when charged below freezing, even if they still run your gear.', try: { hint: 'Try it: drag across freezing and watch the verdict.' } },
    { anchor: 'manual', title: 'Your manual comes first', body: 'Enter the lowest charging temperature your battery’s maker allows, and the verdict follows it.' },
    { anchor: 'sources', title: 'See where it comes from', body: 'Open this for every source, the cold figures, and what the tool leaves out. You can replay this tutorial from the top of the page.' },
  ],
}
