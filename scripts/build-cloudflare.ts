// Builds the static pages for the Cloudflare preview (works the same on Windows, macOS and Linux).
import { spawnSync } from 'node:child_process'
import { readdirSync, renameSync, rmSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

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
