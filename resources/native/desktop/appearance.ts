import type {
  DesktopAppearanceMode,
  DesktopScheme,
  DesktopShortcutHintMode,
  DesktopSidebarIconMode,
  DesktopSidebarPosition,
} from '@stacksjs/stx/native/desktop'
import {
  createDesktopAppearance,
  sidebarIconColor,
  sidebarIconFrameStyle as stxSidebarIconFrameStyle,
  sidebarIconScreenStyle as stxSidebarIconScreenStyle,
} from '@stacksjs/stx/native/desktop'
import { notifyOtherWindows, onDesktopMessage, onSystemScheme, pinAppearance, readCraftStorage, systemScheme, writeCraftStorage } from '../desktop-sync'

const BRAND_TINT_HEX = '#7c3aed'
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
export function selectAppearanceMode(mode: DesktopAppearanceMode | string): DesktopAppearanceMode {
  const selected = appearance.selectAppearanceMode(mode)
  pinAppearance(selected)
  return selected
}
export const selectedShortcutHintMode = appearance.selectedShortcutHintMode
export const selectShortcutHintMode = appearance.selectShortcutHintMode
export const selectedCompactSidebar = appearance.selectedCompactSidebar
export const selectCompactSidebar = appearance.selectCompactSidebar
export const selectedSidebarPosition = appearance.selectedSidebarPosition
export const selectSidebarPosition = appearance.selectSidebarPosition

const SIDEBAR_ICON_PATHS: Readonly<Record<string, string>> = {
  "alerts": "M20 9v2 M15 21v-5a5 5 0 0 1 10 0v5l2 2H13z M18 23a2 2 0 0 0 4 0",
  "status": "M11 11h18v5H11z M11 19h18v5H11z M14.5 13.5h.1 M14.5 21.5h.1 M22 13.5h4 M22 21.5h4",
  "usage": "M13 24v-6 M20 24V11 M27 24v-9 M10 24h20"
}

export function sidebarIconPath(id: string): string {
  return SIDEBAR_ICON_PATHS[id] ?? ''
}

export function sidebarIconFrameStyle(
  scheme: DesktopScheme,
  _themeId?: string,
  _mode?: DesktopSidebarIconMode,
  active = false,
): Record<string, unknown> {
  return stxSidebarIconFrameStyle(scheme, active)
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
  const mode = appearance.selectedAppearanceMode()
  const scheme = mode === 'system' ? system : mode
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
  pinAppearance(appearance.selectedAppearanceMode())
  const stops = [
    onSystemScheme(system => listener(currentLook(system))),
    onDesktopMessage((message) => {
      if (message.type === appearance.messageType)
        listener(currentLook())
    }),
  ]
  return () => stops.forEach(stop => stop())
}
