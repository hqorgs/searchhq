import type { ThemeRoleOverrides } from '@stacksjs/stx/theme-tokens'
import type { CssOptions } from '@stacksjs/ts-css/engine'
import { HOME_CSS } from '../resources/data/home-css'
import { INTERACTION_CSS, INTERACTION_SHORTCUTS } from '../resources/data/interaction-css'

/**
 * The stx colour roles SearchHQ answers, each pointed at its token in
 * `resources/assets/styles/tokens.css` (`--shq-color-<role>`). stx emits
 * `--stx-<role>: var(--shq-color-<role>)` for both modes, so the light and dark
 * values live in one file and a `.dark` or `[data-area="admin"]` override there
 * reaches every utility and every @stacksjs/components component that uses the
 * role.
 */
const ROLES = [
  'fg', 'fg-strong', 'fg-muted', 'fg-soft', 'fg-subtle',
  'page', 'content', 'panel', 'field', 'surface', 'surface-raised', 'surface-sunken',
  'surface-hover', 'surface-raised-hover', 'surface-sunken-hover', 'field-hover',
  'inverse', 'inverse-ink', 'line', 'line-strong', 'line-hover', 'link', 'link-hover',
  ...['accent', 'info', 'success', 'warning', 'danger', 'secondary'].flatMap(tone => [
    tone, `${tone}-solid`, `${tone}-solid-hover`, `${tone}-ink`, `${tone}-soft`, `${tone}-soft-ink`,
  ]),
  'danger-fg', 'danger-line',
] as const

const roles = Object.fromEntries(ROLES.map(role => [role, `var(--shq-color-${role})`]))

/** Colours outside the roles: the dark code panel and the benchmark bars, also in tokens.css. */
const colors = {
  code: Object.fromEntries(['panel', 'bar', 'sunken', 'edge', 'line', 'control', 'control-hover', 'strong', 'fg', 'muted', 'soft', 'accent', 'accent-soft', 'accent-glow', 'success'].map(name => [name, `var(--shq-code-${name})`])),
  chart: { p95: 'var(--shq-chart-p95)', p99: 'var(--shq-chart-p99)' },
}

/** The type scale, as `[size, { lineHeight }]` pairs read from the tokens. */
const TEXT_SIZES = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl'] as const
const fontSize = Object.fromEntries(TEXT_SIZES.map((size): [string, [string, { lineHeight: string }]] => [size, [`var(--shq-text-${size})`, { lineHeight: `var(--shq-leading-${size})` }]]))

/**
 * ts-css (utility CSS) — content globs for STX views.
 *
 * `satisfies` rather than a bare object: this was the one config file checked
 * against nothing, so a misspelled key sat here doing nothing at all. `minify`
 * in particular is read by the dev server and decides whether generated CSS is
 * whitespace-formatted, which is not something you notice by looking.
 *
 * @see https://github.com/stacksjs/ts-css
 */
export default {
  content: [
    './resources/views/**/*.{stx,html}',
    './resources/**/*.{stx,html}',
    './storage/framework/defaults/resources/views/**/*.{stx,html}',
    './storage/framework/defaults/resources/components/**/*.{stx,html}',
    './node_modules/@stacksjs/error-handling/dist/views/**/*.{stx,html}',
  ],
  /*
   * No `preflight` key. There was one - `preflight: true` - and the engine has
   * never had such an option: the real one is `preflights`, and it takes an
   * array of Preflight objects rather than a boolean. So it did nothing, in
   * both spellings, for as long as it was here.
   *
   * Nothing is lost by dropping it. The base reset ships in the `cw-base`
   * layer of the generated CSS either way, which is what the key was reaching
   * for.
   */
  minify: false,

  // The homepage's cinema-bento sheet (resources/data/home-css.ts), scoped to
  // the page that renders it.
  preflights: [
    // Hover, press and focus easing for every link and control. Zero
    // specificity, so the homepage sheet and any utility that names its own
    // transition win.
    { getCSS: () => INTERACTION_CSS },
    { getCSS: () => HOME_CSS },
  ],

  // link-underline, link-quiet, link-fade: see resources/data/interaction-css.ts.
  shortcuts: { ...INTERACTION_SHORTCUTS },

  /*
   * Design tokens (#114). The values live in
   * resources/assets/styles/tokens.css, light and dark; these entries point
   * ts-css utilities at them so a view writes `bg-panel`, `text-sm`,
   * `rounded-panel` or `shadow-md` and never a raw colour or size.
   */
  roles,
  shapes: {
    control: 'var(--shq-radius-control)',
    panel: 'var(--shq-radius-panel)',
    pill: 'var(--shq-radius-pill)',
  },
  theme: {
    extend: { colors },
    fontFamily: {
      sans: ['var(--shq-font-sans)'],
      mono: ['var(--shq-font-mono)'],
    },
    fontSize,
    boxShadow: {
      'xs': 'var(--shq-shadow-xs)',
      'sm': 'var(--shq-shadow-sm)',
      'DEFAULT': 'var(--shq-shadow-sm)',
      'md': 'var(--shq-shadow-md)',
      'lg': 'var(--shq-shadow-lg)',
      'xl': 'var(--shq-shadow-xl)',
      '2xl': 'var(--shq-shadow-xl)',
      'none': 'none',
    },
  },

  /*
   * Classes that only exist at runtime, so no file names them: an icon chosen
   * by a value in the database (`:class="library.icon"`), a colour built from a
   * string. The scanner reads class attributes, string literals in code and an
   * `i-...` icon named by any component prop (`<EmptyState icon="i-...">`), but
   * it cannot read a value it never sees. List those here and they are always
   * generated. Names only: patterns are not supported.
   */
  // safelist: ['i-hugeicons-note-01', 'i-hugeicons-folder-02'],
} satisfies CssOptions & ThemeRoleOverrides
