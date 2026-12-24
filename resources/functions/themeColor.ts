/** The page colour in each theme: `--shq-color-page` in assets/styles/tokens.css. */
export const THEME_COLORS = { light: '#f8f8f7', dark: '#09090b' } as const

/**
 * Colour the browser's own bar like the page. The tags in the document's head
 * follow the system's setting, which is wrong for somebody who picked the
 * other theme here.
 */
export function applyThemeColor(mode: 'light' | 'dark'): void {
  for (const tag of document.querySelectorAll('meta[name="theme-color"]'))
    tag.setAttribute('content', THEME_COLORS[mode])
}
