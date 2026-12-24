import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** What a TypeScript sample in the docs exports, run exactly as it is printed. */
export async function importSample(code: string): Promise<Record<string, (...args: any[]) => any>> {
  const folder = mkdtempSync(join(tmpdir(), 'searchhq-docs-'))
  try {
    const file = join(folder, 'sample.ts')
    writeFileSync(file, code)
    return await import(file)
  }
  finally {
    rmSync(folder, { recursive: true })
  }
}
