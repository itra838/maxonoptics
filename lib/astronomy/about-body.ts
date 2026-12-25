// What a comet's or asteroid's card says in plain words, worked out from its orbit and size, and the
// two grades at the top of the card.
import type { Grade } from './insights'
import type { SmallBody } from './small-bodies'
import type { AsteroidLook } from './small-body-photos'

/** Years for one trip around the Sun; null when the orbit is open or longer than anyone can say. */
export function yearsPerOrbit(b: Pick<SmallBody, 'q' | 'e'>): number | null {
  if (b.e >= 0.999) return null
  return (b.q / (1 - b.e)) ** 1.5
}

const nth = (n: number) => `${n.toLocaleString('en-US')}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
const years = (y: number) => `${y < 20 ? y.toFixed(1).replace(/\.0$/, '') : Math.round(y).toLocaleString('en-US')} years`
const day = (jd: number) => new Date((jd - 2440587.5) * 864e5).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export function aboutBody(b: SmallBody, at: Date, look?: AsteroidLook | null): string {
  const orbit = yearsPerOrbit(b)
  if (b.kind === 'asteroid') {
    const number = Number(b.name.split(' ')[0])
    const name = b.name.replace(/^\d+ /, '')
    const size = look ? ` about ${look.km.toLocaleString('en-US')} km across` : ''
    return [
      name === 'Ceres' ? `Ceres is a dwarf planet${size}, the largest world between Mars and Jupiter and the first one found there.` : `${name} is an asteroid${size}, the ${nth(number)} on the official list.`,
      orbit ? `It circles the Sun once every ${years(orbit)}, mostly between Mars and Jupiter.` : '',
      'Even a large telescope shows it as a point of light. What gives it away is that it moves: take two photos an hour or more apart and see which star has shifted.',
    ].filter(Boolean).join(' ')
  }
  const found = /^[CP]\/(\d{4})/.exec(b.name)?.[1]
  const number = /^(\d+)P/.exec(b.name)?.[1]
  const past = (b.tp - 2440587.5) * 864e5 < at.getTime()
  return [
    `${b.name} is a comet: a lump of ice and dust that gives off a glowing cloud, and often a tail, when the Sun warms it.`,
    number ? `It is the ${nth(Number(number))} comet known to come back.` : found ? `It was found in ${found}.` : '',
    `It ${past ? 'was' : 'will be'} closest to the Sun on ${day(b.tp)}, at ${b.q.toFixed(2)} times our own distance.`,
    orbit && orbit < 200 ? `It returns about every ${years(orbit)}.` : 'One trip around the Sun takes it so long that nobody alive will see it come back.',
  ].filter(Boolean).join(' ')
}

export function bodyDifficulty(b: SmallBody, mag: number): Grade {
  if (b.kind === 'asteroid')
    return mag <= 10
      ? { level: 1, label: 'Easy', note: 'A point of light like a star: short exposures are enough. The fun is catching it move.' }
      : { level: 2, label: 'Moderate', note: 'A faint point of light: exposures of a minute or so, and a chart to tell which dot it is.' }
  // A comet's light is spread out, so it looks fainter than a star of the same magnitude.
  const level = mag <= 7 ? 1 : mag <= 9.5 ? 2 : mag <= 11.5 ? 3 : mag <= 13.5 ? 4 : 5
  return {
    level,
    label: ['Easy', 'Moderate', 'Challenging', 'Hard', 'Expert'][level - 1],
    note: ['Bright: a camera and a short lens on a tripod already show it.', 'A small telescope shows a soft glow, and stacked exposures bring out the tail.', 'Stack many exposures from a dark site, lined up on the comet, for a glow and perhaps a tail.', 'Faint: an hour or more from a dark site, lined up on the comet, for a small smudge.', 'Very faint: a large telescope, a dark site and hours of exposures.'][level - 1],
  }
}

export function bodyRarity(b: SmallBody): Grade {
  const orbit = yearsPerOrbit(b)
  if (b.kind === 'asteroid') return { level: 2, label: 'Every year', note: 'Well placed for a few months about once every year or so.' }
  if (!orbit || orbit >= 200) return { level: 5, label: 'Once only', note: 'It won’t be back in our lifetimes.' }
  return { level: orbit > 20 ? 4 : 3, label: `Every ${orbit < 20 ? orbit.toFixed(1) : Math.round(orbit)} yr`, note: `It returns every ${years(orbit)}.` }
}
