// Saves today's comets and bright asteroids from NASA JPL, for when JPL can't be reached from the site.
// Usage: npx tsx scripts/astronomy/build-small-bodies.ts
import { writeFileSync } from 'node:fs'
import { fetchSmallBodies } from '../../lib/astronomy/small-bodies'

async function main() {
  const bodies = await fetchSmallBodies(Date.now())
  writeFileSync(new URL('../../data/astronomy/small-bodies.json', import.meta.url), `${JSON.stringify({ fetchedAt: new Date().toISOString(), bodies })}\n`)
  console.log(`${bodies.length} objects saved`)
}
void main()
