import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'bun:test'
import theme from '../../config/css'
import { HOME_CSS } from '../../resources/data/home-css'
import { INTERACTION_CSS, INTERACTION_SHORTCUTS } from '../../resources/data/interaction-css'

/**
 * The interaction contract: how links and controls move between rest, hover,
 * press and focus. scripts/validate-interactions.ts measures served pages in
 * Chrome (BASE_URL=http://localhost:3000 bun run interactions:validate); this
 * pins the rules that make those measurements pass.
 */
const flat = (css: string) => css.replace(/\s+/g, ' ')
const read = (path: string) => flat(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'))
const preflights = ((theme as { preflights?: { getCSS: () => string }[] }).preflights ?? []).map(entry => entry.getCSS())
const home = flat(HOME_CSS)
const tokens = read('resources/assets/styles/tokens.css')

describe('the interaction baseline', () => {
  it('is registered ahead of the homepage sheet that refines it', () => {
    expect(preflights.indexOf(INTERACTION_CSS)).toBe(0)
    expect(preflights.indexOf(HOME_CSS)).toBe(1)
  })

  it('declares one 150ms ease-in-out token and eases paint, never layout', () => {
    const css = flat(INTERACTION_CSS)
    expect(css).toContain('html { --t-interactive: 150ms ease-in-out; }')
    expect(css).toContain('transition-duration: 150ms; transition-timing-function: ease-in-out;')
    expect(css).not.toMatch(/transition-property:[^;]*\b(width|height)\b/)
  })

  it('draws the focus ring in the theme\'s accent before falling back to the control\'s own ink', () => {
    // currentColor on a filled button is its dark label, invisible on a dark page.
    expect(flat(INTERACTION_CSS)).toContain('outline: 2px solid var(--focus-ring, var(--accent, var(--stx-accent, currentColor)));')
  })

  it('ships the link shortcuts', () => {
    const shortcuts = (theme as { shortcuts?: Record<string, string> }).shortcuts ?? {}
    for (const name of Object.keys(INTERACTION_SHORTCUTS))
      expect(shortcuts[name]).toBe(INTERACTION_SHORTCUTS[name as keyof typeof INTERACTION_SHORTCUTS])
  })
})

describe('the shared sheet', () => {
  it('site cards ease colour and shadow on the token', () => {
    expect(tokens).toContain('.site-card { transition: border-color var(--t-interactive), background-color var(--t-interactive),')
    expect(tokens).toContain('box-shadow var(--t-interactive); }')
  })

  it('the framework auth forms\' checkbox labels warm on hover', () => {
    expect(tokens).toContain('label:has(> input[type="checkbox"]):hover { color: var(--shq-color-fg-strong); }')
  })
})

describe('the homepage controls', () => {
  it('nothing on the page eases over the old 0.16s plain ease', () => {
    expect(home).not.toMatch(/0\.1[0-9]s ease[,;]/)
  })

  it('pills lift, press and nudge their disc, only with motion allowed', () => {
    const motion = home.slice(home.indexOf('Rex interaction'))
    expect(motion).toContain('@media (prefers-reduced-motion: no-preference)')
    expect(motion).toContain('.cta-pill:hover { translate: 0 -1px; }')
    expect(motion).toContain('.cta-pill:hover .cta-pill-disc { translate: 2px 0; }')
  })

  it('targets tint and rise, FAQ rows and steps warm, the FAQ link underlines', () => {
    expect(home).toContain('.target:hover { background: var(--bento-soft); box-shadow: 0 10px 28px -18px rgba(0, 0, 0, 0.5); }')
    expect(home).toContain('.faq-stack summary:hover, .faq-stack summary:hover i { color: var(--home-accent); }')
    expect(home).toContain('.wf-label:hover { color: var(--bento-ink); }')
    expect(home).toContain('.faq-more a:hover { text-decoration-color: currentColor; }')
  })

  it('pills on the navy band ring in white, not the navy accent', () => {
    expect(home).toContain('.cta-card .cta-pill:focus-visible, .cta-pill--on-wallpaper:focus-visible { outline-color: #f1f5fc; }')
  })

  it('reduced motion keeps the fades and drops the lift', () => {
    const reduce = home.slice(home.lastIndexOf('@media (prefers-reduced-motion: reduce)'))
    expect(reduce).toContain('.target { transition: border-color var(--t-interactive, 150ms ease-in-out), background-color var(--t-interactive, 150ms ease-in-out), box-shadow var(--t-interactive, 150ms ease-in-out); }')
  })
})

describe('the sweep through buddy serve', () => {
  it('marks the engine you are comparing against as the current page', () => {
    const page = readFileSync(new URL('../../resources/views/compare/[engine].stx', import.meta.url), 'utf8')
    expect(page).toContain('aria-current="{{ item.id === engine.id ? \'page\' : \'false\' }}"')
  })
})
