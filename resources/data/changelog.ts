import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

export interface Change {
  /** The part of SearchHQ it is about, such as "billing". Empty when the commit named none. */
  area: string
  text: string
}

export interface Release {
  /** The tag, or null for the first release, which has none before it to compare with. */
  version: string | null
  /** Every commit of it on GitHub. */
  url: string | null
  groups: Array<{ title: string, changes: Change[] }>
}

/** The groups of a release that somebody using SearchHQ notices, and what they are called here. */
const SHOWN: Array<[RegExp, string]> = [[/features/i, 'New'], [/bug fixes/i, 'Fixed'], [/performance/i, 'Faster']]
const COMPARE = /^\[Compare changes\]\((https:\/\/\S+?\.\.\.(\S+?))\)$/

/**
 * Reads what `buddy release` writes to CHANGELOG.md, the latest release first.
 * Each one ends with its contributors. All but the first begin with a line that
 * compares them with the one before.
 */
export function parseChangelog(text: string): Release[] {
  const releases: Release[] = [{ version: null, url: null, groups: [] }]
  let group: Release['groups'][number] | null = null
  let ended = false
  for (const line of text.split('\n')) {
    const compare = COMPARE.exec(line.trim())
    if (compare) {
      releases.push({ version: compare[2]!, url: compare[1]!, groups: [] })
      group = null
      ended = false
      continue
    }
    if (line.startsWith('## ')) {
      if (ended)
        releases.push({ version: null, url: null, groups: [] })
      ended = line === '## Contributors'
      const title = SHOWN.find(([heading]) => heading.test(line))?.[1]
      group = title ? { title, changes: [] } : null
      if (group)
        releases.at(-1)!.groups.push(group)
      continue
    }
    if (!group || !line.startsWith('- '))
      continue
    const [, area = '', change = ''] = /^- (?:\*\*(.+?)\*\*: )?(.*?)(?: \(\[[0-9a-f]{7,}\]\(.*)?$/.exec(line) ?? []
    if (change)
      group.changes.push({ area, text: change.charAt(0).toUpperCase() + change.slice(1) })
  }
  return releases.filter(release => release.groups.some(({ changes }) => changes.length))
}

let read: Release[] | undefined

/** The releases of the running version. */
export function releases(): Release[] {
  if (!read) {
    const path = resolve(process.cwd(), 'CHANGELOG.md')
    read = existsSync(path) ? parseChangelog(readFileSync(path, 'utf8')) : []
  }
  return read
}

/** Where a release is on /changelog. */
export function releaseId(release: Release): string {
  return release.version ?? 'first'
}

export function releaseName(release: Release): string {
  return release.version ? `SearchHQ ${release.version}` : 'The first release'
}

function xml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** The releases as RSS 2.0. The changelog has no dates, so the feed gives none. */
export function changelogFeed(list: Release[], site: string): string {
  const items = list.map((release) => {
    const link = `${site}/changelog#${releaseId(release)}`
    const body = release.groups.map(({ title, changes }) => `<h3>${title}</h3><ul>${changes.map(({ area, text }) => `<li>${area ? `<b>${xml(area)}</b>: ` : ''}${xml(text)}</li>`).join('')}</ul>`).join('')
    return `<item><title>${xml(releaseName(release))}</title><link>${xml(link)}</link><guid isPermaLink="true">${xml(link)}</guid><description>${xml(body)}</description></item>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>SearchHQ changelog</title><link>${xml(site)}/changelog</link><description>What is new, fixed and faster in SearchHQ.</description><language>en</language><atom:link href="${xml(site)}/changelog.xml" rel="self" type="application/rss+xml"/>${items.join('')}</channel></rss>
`
}
