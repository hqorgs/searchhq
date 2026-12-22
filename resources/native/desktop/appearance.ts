import type { DesktopScheme, DesktopSidebarIconMode } from '@stacksjs/stx/native/desktop'
import { createDesktopAppearance, sidebarIconColor } from '@stacksjs/stx/native/desktop'
import { notifyOtherWindows, readCraftStorage, writeCraftStorage } from '../desktop-sync'

export type Scheme = DesktopScheme

const appearance = createDesktopAppearance({
  storagePrefix: 'searchhq',
  defaults: { light: 'lavender-postcard', dark: 'velvet-dusk' },
  readStorage: readCraftStorage,
  writeStorage: writeCraftStorage,
  notifyOtherWindows,
})

export const defaultThemes = appearance.defaults
export const paletteFor = appearance.paletteFor
export const themeOptions = appearance.themeOptions
export const selectedTheme = appearance.selectedTheme
export const selectTheme = appearance.selectTheme
export const desktopTheme = appearance.desktopTheme
export const desktopThemeCss = appearance.cssVariables

export const sidebarIconModeOptions = appearance.sidebarIconModeOptions
export const selectedSidebarIconMode = appearance.selectedSidebarIconMode
export const selectSidebarIconMode = appearance.selectSidebarIconMode
export const sidebarIconUri = appearance.sidebarIconUri

export const SIDEBAR_ICON_PATHS: Readonly<Record<string, string>> = {
  "alerts": "M20 9v2 M15 21v-5a5 5 0 0 1 10 0v5l2 2H13z M18 23a2 2 0 0 0 4 0",
  "status": "M11 11h18v5H11z M11 19h18v5H11z M14.5 13.5h.1 M14.5 21.5h.1 M22 13.5h4 M22 21.5h4",
  "usage": "M13 24v-6 M20 24V11 M27 24v-9 M10 24h20",
}

export function sidebarIcon(
  id: string,
  scheme: DesktopScheme,
  themeId: string,
  mode?: DesktopSidebarIconMode,
  active = false,
): string {
  const path = SIDEBAR_ICON_PATHS[id]
  return path
    ? appearance.sidebarIconUri(path, scheme, themeId, { mode, active })
    : `bundle://sidebar/${id}.svg`
}

export function sidebarIconPath(id: string): string {
  return SIDEBAR_ICON_PATHS[id] ?? ''
}

export function sidebarIconStroke(
  scheme: DesktopScheme,
  themeId: string,
  mode?: DesktopSidebarIconMode,
): string {
  return sidebarIconColor(appearance.paletteFor(scheme, themeId), mode ?? appearance.selectedSidebarIconMode())
}

export function sidebarIconTile(scheme: DesktopScheme): string {
  return scheme === 'dark' ? '#282b30' : '#656970'
}
