import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

export interface PinnedElements {
  src: string
  integrity: string
}

/**
 * The widget bundle at the address that never changes, with the hash that
 * proves it, from the manifest `buddy build:web-components` writes. Null in a
 * checkout that has not built it.
 */
export function pinnedElements(): PinnedElements | null {
  const manifestPath = resolve(process.cwd(), 'public/elements/manifest.json')
  if (!existsSync(manifestPath))
    return null
  const { immutableEntrypoint, files } = JSON.parse(readFileSync(manifestPath, 'utf8')) as { immutableEntrypoint: string, files: Array<{ path: string, integrity: string }> }
  const integrity = files.find(file => file.path === immutableEntrypoint)?.integrity
  return integrity ? { src: `https://searchhq.org${immutableEntrypoint}`, integrity } : null
}
