/** The page colour in each theme: `--shq-color-page` in assets/styles/tokens.css. */
export const THEME_COLORS = { light: '#f8f8f7', dark: '#09090b' } as const

/**
 * Colour the browser's own bar like the page. The tags in the document's head
 * follow the system's setting, which is wrong for somebody who picked the
 * other theme here. Each tag names both colours in `data-light` and
 * `data-dark` (resources/partials/head.stx): the brand's on the marketing
 * pages, the chosen Rex theme's on the dashboard.
 */
export function applyThemeColor(mode: 'light' | 'dark'): void {
  for (const tag of document.querySelectorAll('meta[name="theme-color"]'))
    tag.setAttribute('content', tag.getAttribute(`data-${mode}`) || THEME_COLORS[mode])
}
