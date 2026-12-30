import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { cameFromOwnPage, isThemeId, THEME_PICKER_PATH, themeCookie } from '../../Support/web-theme'

/**
 * Store a dashboard theme choice (hqorgs/searchhq#2).
 *
 * The Appearance section of the account page is a set of plain forms whose
 * buttons submit here, and this answers with a 303 back to it. Plain HTML
 * keeps the picker working with no client code, and the next page is themed
 * by the server from its first paint.
 *
 * The choice is a display preference kept in a cookie, so it needs no
 * session. The origin check stops another site from re-theming a visitor.
 * System, Light and Dark are not stored here: they are the site's colour mode
 * (config/ui.ts), which <ThemeToggle> keeps in the browser.
 */
export default new Action({
  name: 'SaveThemeAction',
  description: 'Save the light or dark Rex theme for the dashboard',
  method: 'POST',
  apiResponse: false,

  async handle(request) {
    if (!cameFromOwnPage(request, String(config.app.url || '')))
      return new Response('Forbidden', { status: 403 })

    const field = (name: string) => String(request.get(name) ?? '')
    const scheme = field('scheme')
    const theme = field('theme')
    if ((scheme !== 'light' && scheme !== 'dark') || !isThemeId(scheme, theme))
      return new Response('Unknown theme', { status: 422 })

    // Secure only over https, so local development on http still keeps the cookie.
    const proto = request.headers.get('x-forwarded-proto') || (String(request.url).startsWith('https:') ? 'https' : 'http')
    const setCookie = themeCookie(scheme, theme, proto === 'https')

    return new Response(null, {
      status: 303,
      headers: { 'Location': THEME_PICKER_PATH, 'Set-Cookie': setCookie, 'Cache-Control': 'no-store' },
    })
  },
})
