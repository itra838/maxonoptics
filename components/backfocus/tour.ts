import type { ToolTourConfig } from '@/components/suite/ToolTour'

export const TOUR: ToolTourConfig = {
  key: 'maxon.backfocus.tour.v1',
  steps: [
    { anchor: 'starter', title: 'Start from an example', body: 'Load a train close to yours, then swap in your own parts. Your changes are kept in the page’s address, so you can bookmark or share them.', try: { hint: 'Try it: choose another example.' } },
    { anchor: 'parts', title: 'Build your train', body: 'Parts run from the corrector to the camera sensor. Choose each one from its list, drag it to reorder, and type a caliper reading when you have measured it. The slider icon opens threads, notes and the source.', try: { hint: 'Try it: change a part or a length.' } },
    { anchor: 'glass', title: 'Count the filter glass', body: 'Glass between the corrector and the sensor pushes focus back, so the train must be longer. Add each filter you image through and say where it sits.' },
    { anchor: 'difference', title: 'Read the difference', body: 'This is how far your parts are from the distance your corrector asks for. Minus means too short, plus means too long. The sums below show how it was worked out.' },
    { anchor: 'rings', title: 'Fix it with rings', body: 'The spacer and shim sizes that close the gap. Checks under it warn about threads that do not meet and lengths nobody has confirmed. If a store part would close the gap, it appears below the train and you can try it there first.' },
    { anchor: 'bench', title: 'See it to scale', body: 'Your train from the side. The bright bar is the sensor, and the dashed line is where it should be.' },
    { anchor: 'tuning', title: 'Tune it under the stars', body: 'Corner stars have the final word. Shoot these test spacings, compare the corners, and print the sheet to take outside.' },
    { anchor: 'specs', title: 'Find a part that fits', body: 'Open this to search store parts by name, maker or thread, and put one straight into your train. You can replay this tutorial from the top of the page.' },
  ],
}
