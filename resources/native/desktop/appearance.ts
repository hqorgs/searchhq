import type {
  DesktopAppearanceMode,
  DesktopLook,
  DesktopScheme,
  DesktopShortcutHintMode,
  DesktopSidebarIconMode,
  DesktopSidebarPosition,
} from '@stacksjs/stx/native/desktop'
import {
  createDesktopAppearance,
  sidebarIconColor,
  sidebarIconScreenStyle as stxSidebarIconScreenStyle,
} from '@stacksjs/stx/native/desktop'
import { notifyOtherWindows, onDesktopMessage, onSystemScheme, readCraftStorage, systemScheme, writeCraftStorage } from '../desktop-sync'

/** SearchHQ violet: the default themes' sidebar tiles, and the phone app's tint. */
export const BRAND_TINT_HEX = '#7c3aed'
const DEFAULT_LIGHT_ID = 'lavender-postcard'
const DEFAULT_DARK_ID = 'velvet-dusk'

const appearance = createDesktopAppearance({
  storagePrefix: 'searchhq',
  defaults: { light: DEFAULT_LIGHT_ID, dark: DEFAULT_DARK_ID },
  readStorage: readCraftStorage,
  writeStorage: writeCraftStorage,
  notifyOtherWindows,
})

export const defaultThemes = appearance.defaults
export const paletteFor = appearance.paletteFor
export const themeOptions = appearance.themeOptions
export const themeSwatches = appearance.themeSwatches
export const selectedTheme = appearance.selectedTheme
export const selectTheme = appearance.selectTheme
export const desktopTheme = appearance.desktopTheme

export const interfaceOptions = appearance.interfaceOptions
export const sidebarIconModeOptions = appearance.sidebarIconModeOptions
export const selectedSidebarIconMode = appearance.selectedSidebarIconMode
export const selectSidebarIconMode = appearance.selectSidebarIconMode
export const selectedAppearanceMode = appearance.selectedAppearanceMode
// stx pins the Craft host to the saved mode when it loads and on every change.
export const selectAppearanceMode = appearance.selectAppearanceMode
export const selectedShortcutHintMode = appearance.selectedShortcutHintMode
export const selectShortcutHintMode = appearance.selectShortcutHintMode
export const selectedCompactSidebar = appearance.selectedCompactSidebar
export const selectCompactSidebar = appearance.selectCompactSidebar
export const selectedSidebarPosition = appearance.selectedSidebarPosition
export const selectSidebarPosition = appearance.selectSidebarPosition
/** Every saved appearance choice at once: mode, light theme, dark theme. */
export const selectedLook = appearance.look

export type { DesktopAppearanceMode, DesktopLook }

const SIDEBAR_ICON_PATHS: Readonly<Record<string, string>> = {
  "alerts": "M20 9v2 M15 21v-5a5 5 0 0 1 10 0v5l2 2H13z M18 23a2 2 0 0 0 4 0",
  "status": "M11 11h18v5H11z M11 19h18v5H11z M14.5 13.5h.1 M14.5 21.5h.1 M22 13.5h4 M22 21.5h4",
  "usage": "M13 24v-6 M20 24V11 M27 24v-9 M10 24h20"
}

export function sidebarIconPath(id: string): string {
  return SIDEBAR_ICON_PATHS[id] ?? ''
}

export function sidebarIconScreenStyle(
  scheme: DesktopScheme,
  themeId: string,
  mode?: DesktopSidebarIconMode,
  active = false,
): Record<string, unknown> {
  const resolvedMode = mode ?? appearance.selectedSidebarIconMode()
  const palette = appearance.paletteFor(scheme, themeId)
  const isDefault = palette.id === DEFAULT_LIGHT_ID || palette.id === DEFAULT_DARK_ID
  return stxSidebarIconScreenStyle(scheme, palette, {
    mode: resolvedMode,
    active,
    tintHex: resolvedMode === 'theme' && isDefault ? BRAND_TINT_HEX : undefined,
  })
}

/**
 * One flat tile behind each sidebar glyph: the screen's own colour with no
 * bezel, border or bevel, so the glyph gets the whole tile instead of an
 * 11px corner of a framed screen.
 */
export function sidebarIconTileStyle(
  scheme: DesktopScheme,
  themeId: string,
  mode?: DesktopSidebarIconMode,
  active = false,
): Record<string, unknown> {
  const screen = sidebarIconScreenStyle(scheme, themeId, mode, active)
  return { backgroundColor: screen.gradientVia ?? screen.gradientFrom }
}

export function sidebarIconStroke(
  scheme: DesktopScheme,
  themeId: string,
  mode?: DesktopSidebarIconMode,
  _active = false,
): string {
  const resolvedMode = mode ?? appearance.selectedSidebarIconMode()
  if (resolvedMode === 'rex-green')
    return '#a3efa1'
  if (resolvedMode === 'monochrome')
    return '#f1f5f9'
  const palette = appearance.paletteFor(scheme, themeId)
  if (palette.id === DEFAULT_LIGHT_ID || palette.id === DEFAULT_DARK_ID)
    return '#ffffff'
  return sidebarIconColor(palette, resolvedMode)
}

/** Everything Settings can change about how a window looks. */
export interface Look {
  scheme: DesktopScheme
  themeId: string
  iconMode: DesktopSidebarIconMode
  shortcutHints: DesktopShortcutHintMode
  compact: boolean
  sidebar: DesktopSidebarPosition
}

export function currentLook(system: DesktopScheme = systemScheme()): Look {
  const scheme = activeScheme(appearance.selectedAppearanceMode(), system)
  return {
    scheme,
    themeId: appearance.selectedTheme(scheme),
    iconMode: appearance.selectedSidebarIconMode(),
    shortcutHints: appearance.selectedShortcutHintMode(),
    compact: appearance.selectedCompactSidebar(),
    sidebar: appearance.selectedSidebarPosition(),
  }
}

/** Hear the look after macOS or another window changed it. */
export function onLookChange(listener: (look: Look) => void): () => void {
  const stops = [
    onSystemScheme(system => listener(currentLook(system))),
    onDesktopMessage((message) => {
      if (message.type === appearance.messageType)
        listener(currentLook())
    }),
  ]
  return () => stops.forEach(stop => stop())
}

/**
 * The scheme a screen should draw: the saved Light or Dark choice when the
 * person pinned one in Settings, otherwise what the system reports.
 */
export function activeScheme(mode: DesktopAppearanceMode, system: DesktopScheme): DesktopScheme {
  return mode === 'light' || mode === 'dark' ? mode : system
}

const appearanceListeners = new Set<() => void>()

/**
 * Listen for theme or appearance changes made in this process. A phone tab
 * hears the choices made in its own bundle here; the others read the saved
 * look again when they come back into view.
 */
export function onAppearanceChange(listener: () => void): () => void {
  appearanceListeners.add(listener)
  return () => appearanceListeners.delete(listener)
}

function emitAppearanceChange(): void {
  for (const listener of appearanceListeners) {
    try {
      listener()
    }
    catch {}
  }
}

/** Save a theme for one scheme, under the keys the Mac app reads, and tell this bundle's screens. */
export function chooseTheme(scheme: DesktopScheme, id: string): string {
  const saved = appearance.selectTheme(scheme, id)
  emitAppearanceChange()
  return saved
}

/** Save System, Light or Dark, under the key the Mac app reads, and tell this bundle's screens. */
export function chooseAppearanceMode(mode: DesktopAppearanceMode): DesktopAppearanceMode {
  const saved = appearance.selectAppearanceMode(mode)
  emitAppearanceChange()
  return saved
}

/**
 * The phone's surfaces, taken from the same Rex theme as the Mac app. Every
 * colour a phone screen draws comes from here, so a theme picked on either
 * device looks the same on both.
 */
export function mobileAppearance(scheme: DesktopScheme, id?: string | null) {
  const rex = appearance.desktopTheme(scheme, id ?? appearance.selectedTheme(scheme))
  return {
    id: rex.id,
    name: rex.name,
    scheme,
    canvas: { backgroundColor: rex.terminalBackground },
    // The pane colour rather than the raised one: secondary text on the raised
    // surface falls just under 4.5:1 in a few dark palettes.
    header: { backgroundColor: rex.paneBackground, borderColor: rex.strokeSubtle },
    card: { backgroundColor: rex.paneBackground, borderColor: rex.strokeSubtle },
    field: { backgroundColor: rex.surfaceSubtle, borderColor: rex.strokeSubtle, color: rex.content },
    chip: { backgroundColor: rex.surfaceSubtle, borderColor: rex.strokeSubtle },
    chipActive: { backgroundColor: rex.accentSolid, borderColor: rex.accentSolid },
    primary: { backgroundColor: rex.accentSolid },
    onPrimary: { color: rex.accentOnSolid },
    text: { color: rex.content },
    secondary: { color: rex.contentSecondary },
    accentText: { color: rex.link.color },
    line: { borderColor: rex.strokeSubtle },
    good: { color: rex.good.color },
    caution: { color: rex.caution.color },
    alert: { color: rex.alert.color },
    error: { backgroundColor: rex.dangerTint.backgroundColor, borderColor: rex.dangerTint.borderColor },
    errorText: { color: rex.alert.color },
  }
}

export type MobileAppearance = ReturnType<typeof mobileAppearance>
