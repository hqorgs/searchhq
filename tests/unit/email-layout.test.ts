/**
 * The HQ email layout.
 *
 * SearchHQ kept its own copy of the framework's EmailLayout.stx to draw the
 * HQ lockup, indent the list bullets and honour an interpolated accentBar.
 * The framework layout does all three since Stacks 0.76.34, so the copy is
 * gone and every email, the framework's own included, renders through the
 * framework layout. These tests render real emails to keep it that way.
 */
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { template } from '@stacksjs/email'

const ROOT = join(import.meta.dir, '../..')
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8')

describe('the framework layout', () => {
  test('is not overridden by a stale copy in the app', () => {
    expect(existsSync(join(ROOT, 'resources/components/Email/EmailLayout.stx'))).toBe(false)
  })
})

describe('the HQ lockup', () => {
  test('the mark is a 128px PNG, since mail clients do not render SVG', () => {
    const png = readFileSync(join(ROOT, 'public/email-mark.png'))
    expect([...png.subarray(1, 4)].map(b => String.fromCharCode(b)).join('')).toBe('PNG')
    expect(png.readUInt32BE(16)).toBe(128)
    expect(png.readUInt32BE(20)).toBe(128)
  })

  test('a framework email renders the mark, the name and the HQ chip', async () => {
    const { html } = await template('password-changed', {
      variables: { appName: 'SearchHQ', appUrl: 'https://searchhq.org', changedAt: 'now' },
      inline: true,
    })
    expect(html).toContain('src="https://searchhq.org/email-mark.png"')
    expect(html).toMatch(/class="email-brand-name"[^>]*>Search</)
    expect(html).toMatch(/class="email-brand-chip"[^>]*>HQ</)
    expect(html).not.toContain('width:9px;height:9px;border-radius:5px')
  })

  test('the bullets sit 30px in, past the 20px the templates set inline', async () => {
    const { html } = await template('password-changed', {
      variables: { appName: 'SearchHQ', appUrl: 'https://searchhq.org', changedAt: 'now' },
      inline: true,
    })
    // The inliner puts the !important rule on the element; it beats the
    // template's own `padding:0 0 0 20px` wherever it lands.
    expect(html).toMatch(/<ul class="email-list" style="[^"]*padding-left:30px !important/)
  })

  test('an interpolated accentBar draws the bar the framework drops', async () => {
    const { html } = await template('notification', {
      variables: { appName: 'SearchHQ', appUrl: 'https://searchhq.org', level: 'error', title: 'Disk almost full', message: 'x' },
      inline: true,
    })
    expect(html).toMatch(/height:3px;[^"]*background-color:#/)
  })

  test('the app\'s own emails use the layout too, so they carry the lockup', async () => {
    for (const name of ['welcome'] as const) {
      const source = read(`resources/emails/${name}.stx`)
      expect({ name, layout: /<EmailLayout\s/.test(source) && !source.includes('<!DOCTYPE') }).toEqual({ name, layout: true })
      const { html } = await template(name, { variables: { appName: 'SearchHQ', appUrl: 'https://searchhq.org' }, inline: true })
      expect({ name, chip: /class="email-brand-chip"[^>]*>HQ</.test(html) }).toEqual({ name, chip: true })
      // An attribute that opens with an interpolation is not evaluated; the
      // digest's subject once arrived in inboxes as raw braces.
      expect({ name, raw: /&#123;|\{\{/.test(html) }).toEqual({ name, raw: false })
    }
  })

  test('a bare-host app URL still gives an absolute logo and link', async () => {
    // Several apps fall back to `stacks.localhost`-style URLs with no scheme.
    const { html } = await template('password-changed', { variables: { appName: 'SearchHQ', appUrl: 'searchhq.org' }, inline: true })
    expect(html).toContain('src="https://searchhq.org/email-mark.png"')
    expect(html).toContain('href="https://searchhq.org" style="text-decoration:none')
  })

  test('a header that links deeper still loads the mark from the site root', async () => {
    const { html } = await template('password-changed', { variables: { appName: 'SearchHQ', appUrl: 'https://searchhq.org/dashboard/keys?x=1' }, inline: true })
    expect(html).toContain('src="https://searchhq.org/email-mark.png"')
  })

  test('the chip turns dark with the rest of the card', async () => {
    const { html } = await template('password-changed', { variables: { appName: 'SearchHQ', appUrl: 'https://searchhq.org' }, inline: true })
    expect(html).toContain('.email-brand-chip { background-color: #27272a !important;')
    expect(html).toContain('[data-ogsc] .email-brand-chip { background-color: #27272a !important;')
  })
})
