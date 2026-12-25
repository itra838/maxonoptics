import type { ToolTourConfig } from '@/components/suite/ToolTour'

export const TOUR: ToolTourConfig = {
  key: 'maxon.photoCheck.tour.v1',
  steps: [
    { anchor: 'checks', title: 'Five checks', body: 'Start with one photo or a whole night. The other three help you set up: focus with a mask, line up mirrors, and get to know your camera.' },
    { anchor: 'open', title: 'Open a photo, or try the example', body: 'FITS and XISF files from astronomy cameras work, and so do PNG and JPG. The photo is measured on your own device and is never sent anywhere.' },
    { anchor: 'verdict', title: 'The answer first', body: 'One line says what stands out. Below it is the likely cause, what to try, and the numbers behind it.' },
    { anchor: 'corners', title: 'Corners side by side', body: 'Compare these nine pieces. One soft side points to tilt. All four corners soft points to spacing.' },
    { anchor: 'method', title: 'How it measures', body: 'Every rule, limit and source is written down here, with what the tool cannot know.' },
  ],
}
