// Builds the static pages for the Cloudflare preview (works the same on Windows, macOS and Linux).
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { catalogueVersion } from '../lib/commerce/catalogue-version'
import { headersFile } from '../lib/seo/security-headers'

async function main() {
  // The same public settings the site itself is built with.
  if (existsSync('.env.production')) process.loadEnvFile('.env.production')
  const shop = { domain: process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN ?? '', token: process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_TOKEN ?? '' }
  // Read before the pages are built: a change made meanwhile then shows up as a difference at the next hourly check.
  const version = process.env.NEXT_PUBLIC_COMMERCE_PROVIDER === 'shopify' ? await catalogueVersion(shop) : null

  const { status } = spawnSync(process.execPath, ['node_modules/next/dist/bin/next', 'build'], {
    stdio: 'inherit',
    env: { ...process.env, CLOUDFLARE: '1' },
  })
  if (status !== 0) process.exit(status ?? 1)

  // The browser asks for prefetch files as "__next.tools.__PAGE__.txt". On Windows, Next.js writes
  // them as nested folders ("__next.tools/__PAGE__.txt"), so flatten those to the expected names.
  for (const dir of readdirSync('out', { recursive: true, withFileTypes: true })) {
    if (!dir.isDirectory() || !dir.name.startsWith('__next.')) continue
    const root = join(dir.parentPath, dir.name)
    for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue
      const path = join(file.parentPath, file.name)
      renameSync(path, join(dir.parentPath, relative(dir.parentPath, path).split(sep).join('.')))
    }
    rmSync(root, { recursive: true })
  }

  // Cloudflare reads this file and sends the rules with every page. It does not serve the file itself.
  writeFileSync(join('out', '_headers'), headersFile())
  if (version) writeFileSync(join('out', 'catalogue-version.txt'), version)
}

main().catch((e) => { console.error(e); process.exit(1) })
