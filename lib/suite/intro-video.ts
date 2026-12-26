// The Sky Explorer intro video: one entry for the player, the watch page, structured data and the sitemap.
// A new cut gets new file names, a new `published` time, and its own chapters and length.
const FILE = '/videos/sky-explorer-intro'

export const INTRO_VIDEO = {
  path: '/tools/sky-planner/intro',
  name: 'Maxon Sky Explorer: plan your whole night before you set up',
  description: 'Forecast, targets, framing and timing for one clear night: how the free Maxon Sky Explorer plans it in your browser, shown in 43 seconds.',
  /** When this cut was first put online */
  published: '2026-12-27T00:00:00+02:00',
  seconds: 43,
  width: 1920,
  height: 1080,
  /** 1080p. Small screens get `small`, at 720p. */
  src: `${FILE}-1080.mp4`,
  small: `${FILE}-720.mp4`,
  poster: `${FILE}.webp`,
  thumb: `${FILE}-small.webp`,
  /** 1200 x 630, for shared links and search engines */
  share: `${FILE}.jpg`,
  /** The film has music and no speech, so `text` says what is on screen. */
  chapters: [
    { at: 0, title: 'One clear night', text: 'A dark sky, and the question every clear night starts with: where do you point?' },
    { at: 4, title: 'What it does', text: 'Your whole night, planned before you set up.' },
    { at: 8, title: 'Is tonight worth it?', text: 'An hour-by-hour forecast of cloud, seeing, transparency, wind and rain. This night gets a “Go” from dusk to dawn.' },
    { at: 12, title: 'Targets ranked for your gear', text: 'Every target gets a score out of 100 for your place, your telescope and the hour. The Pleiades come first, with 98.' },
    { at: 16, title: 'Through your own telescope', text: 'The view dives into the Pleiades and draws the exact frame of the telescope and camera, which you can turn.' },
    { at: 22, title: 'The best hours', text: 'When the target is high, the sky is dark and the Moon is out of the way: 7:41 PM to 9:41 PM.' },
    { at: 26, title: 'How long to shoot', text: 'The plan works out 40 photos of 3 minutes each.' },
    { at: 30, title: 'The rest of the night', text: 'Four targets, one after another, fill the hours until dawn.' },
    { at: 34, title: 'Take it outside', text: 'The same plan on a phone, with a countdown to the next step.' },
    { at: 38, title: 'Free in your browser', text: 'No account, nothing to install.' },
  ],
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
