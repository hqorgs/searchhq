import { describe, expect, it } from 'bun:test'
import { changelogFeed, parseChangelog, releaseName } from '../../resources/data/changelog'

// As `buddy release` writes it: the first release has no line to compare with.
const TEXT = `# SearchHQ Changelog

[Compare changes](https://github.com/hqorgs/searchhq/compare/v0.1.0...v0.2.0)

## ✨ Features

- **docs**: show \`<b>\` & more ([b5c59ca](https://github.com/hqorgs/searchhq/commit/b5c59ca)) _(by Chris)_

## 🔧 Chores

- **deps**: update stx ([1c95cb8](https://github.com/hqorgs/searchhq/commit/1c95cb8)) _(by Chris)_

## Contributors

- _Chris_

## 🐛 Bug Fixes

- keep a name (and its key) ([446fe01](https://github.com/hqorgs/searchhq/commit/446fe01)) _(by Chris)_
`

describe('the changelog', () => {
  it('keeps what people using SearchHQ notice, release by release', () => {
    const releases = parseChangelog(TEXT)
    expect(releases).toEqual([
      { version: 'v0.2.0', url: 'https://github.com/hqorgs/searchhq/compare/v0.1.0...v0.2.0', groups: [{ title: 'New', changes: [{ area: 'docs', text: 'Show `<b>` & more' }] }] },
      { version: null, url: null, groups: [{ title: 'Fixed', changes: [{ area: '', text: 'Keep a name (and its key)' }] }] },
    ])
    expect(releases.map(releaseName)).toEqual(['SearchHQ v0.2.0', 'The first release'])
  })

  it('has no release before the first one is made', () => {
    expect(parseChangelog('# SearchHQ Changelog\n')).toEqual([])
  })

  it('escapes the feed twice where it carries HTML', () => {
    const feed = changelogFeed(parseChangelog(TEXT), 'https://searchhq.org')
    expect(feed).toContain('<link>https://searchhq.org/changelog#v0.2.0</link>')
    expect(feed).toContain('Show `&amp;lt;b&amp;gt;` &amp;amp; more')
  })
})
