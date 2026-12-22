// Number formats and fixed wording shared by the screen and the printed field sheet.
export const TOOL_TITLE = 'Backfocus & Optical-Train Reference'

export const fixed = (x: number, digits = 2) => (Math.abs(x) < 0.5 / 10 ** digits ? 0 : x).toFixed(digits)
/** "+0.68", "−0.68" or "0.00", with a true minus sign */
export function signed(x: number, digits = 2): string {
  const s = fixed(Math.abs(x), digits)
  if (Number(s) === 0) return s
  return `${x > 0 ? '+' : '−'}${s}`
}

export const TUNING_NOTE = {
  spacing: 'Backfocus error looks the same in all four corners. Stars stretched along lines from the center (radial) usually mean the sensor is too close. Stars stretched around the center (tangential) usually mean it is too far.',
  other: 'If one side or corner is worse, suspect sensor tilt. If the pattern changes as the telescope moves, suspect flexure. If stars at the center are misshapen too, check collimation, focus and guiding first.',
  test: 'Some designs reverse the radial and tangential signs. Trust the direction that improves all four corners, and refocus after every change.',
}
