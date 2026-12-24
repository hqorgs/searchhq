import type { NativeCraft, NativeDesktop } from '@stacksjs/stx/native/runtime/craft'

type Scheme = 'light' | 'dark'

/** The Craft bridge; undefined in a test or a browser. */
function craft(): Partial<NativeCraft> | undefined {
  return (globalThis as { craft?: Partial<NativeCraft> }).craft
}

export function desktop(): NativeDesktop | undefined {
  return craft()?.desktop
}

export function readCraftStorage(key: string): string | null {
  const value = craft()?.storage?.getSync(key)
  return typeof value === 'string' && value ? value : null
}

export function writeCraftStorage(key: string, value: string): void {
  craft()?.storage?.setSync(key, value)
}

/** A parameter this window was opened with. */
export function windowParam(key: string): string {
  const value = craft()?.route?.params?.[key]
  return typeof value === 'string' ? value : ''
}

/** "1.2.0 (34)", or that the app does not know. */
export function appVersionLabel(): string {
  const { version = '', build = '' } = craft()?.app ?? {}
  return version ? (build ? `${version} (${build})` : version) : 'Unknown'
}

export function notifyOtherWindows(message: object): void {
  void desktop()?.post(message)
}

export function onDesktopMessage(handler: (message: Record<string, unknown>) => void): () => void {
  return desktop()?.onMessage((message) => {
    if (message && typeof message === 'object')
      handler(message as Record<string, unknown>)
  }) ?? (() => {})
}

/** Open Settings, or bring it forward, on `pane`. */
export function openSettings(pane: string): void {
  void desktop()?.openWindow({
    name: 'settings',
    route: 'Settings',
    title: 'SearchHQ Settings',
    titlebarStyle: 'transparent',
    width: 780,
    height: 540,
    minWidth: 660,
    minHeight: 460,
    params: { pane },
  })
  // An open window keeps its first params, so tell it as well.
  notifyOtherWindows({ type: 'searchhq:settings-pane', pane })
}

export function systemScheme(): Scheme {
  return craft()?.appearance?.colorScheme() ?? 'light'
}

export function onSystemScheme(handler: (scheme: Scheme) => void): () => void {
  return craft()?.appearance?.onChange(handler) ?? (() => {})
}

/** Pin the app's windows to light or dark, or let them follow macOS. */
export function pinAppearance(mode: 'system' | Scheme): void {
  void desktop()?.appearance?.set(mode)
}

/** Show the open alerts beside the menu-bar icon; nothing when there are none. */
export function showInMenuBar(alerts: number, tooltip: string): void {
  void desktop()?.statusItem?.update({ id: 'searchhq', title: alerts > 0 ? String(alerts) : '', tooltip })
}

/** Run the menu-bar item's own commands. Returns false for any other. */
export function runTrayCommand(id: string): boolean {
  if (id === 'open-main')
    void desktop()?.openWindow({ name: 'main', route: 'Main' })
  else if (id === 'settings')
    openSettings('general')
  else if (id === 'quit')
    void desktop()?.quit()
  else
    return false
  return true
}
