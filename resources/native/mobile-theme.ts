import type { DesktopScheme } from '@stacksjs/stx/native/desktop'
import { derived, state } from '@stacksjs/stx'
import { activeScheme, mobileAppearance, onAppearanceChange, selectedLook } from './desktop/appearance'
import { onSystemScheme, systemScheme } from './desktop-sync'

/**
 * The theme a phone screen draws with. Every tab calls this. Each tab runs as
 * its own bundle, so a theme or appearance chosen on the Settings tab reaches
 * the Status tab when it comes back into view, and the choice is the same one
 * the Mac app saves.
 */
export function useMobileTheme() {
  const system = state<DesktopScheme>(systemScheme())
  const look = state(selectedLook())
  const scheme = derived<DesktopScheme>(() => activeScheme(look().appearanceMode, system()))
  const ui = derived(() => mobileAppearance(scheme(), look()[scheme()]))

  /** Start following system and in-app changes. Returns the cleanup for onMount. */
  function follow(): () => void {
    const stopScheme = onSystemScheme(next => system.set(next))
    const stopLook = onAppearanceChange(() => look.set(selectedLook()))
    const stopAppear = onScreenAppear(() => look.set(selectedLook()))
    return () => {
      stopScheme()
      stopLook()
      stopAppear()
    }
  }

  return { look, scheme, ui, follow, refreshLook: () => look.set(selectedLook()) }
}

type AppearHost = { craft?: { navigation?: { onAppear?: (listener: () => unknown) => unknown } } }

/** Run a listener each time this screen comes into view, where the host says so. */
export function onScreenAppear(listener: () => void): () => void {
  try {
    const stop = (globalThis as AppearHost).craft?.navigation?.onAppear?.(listener)
    return typeof stop === 'function' ? stop as () => void : () => {}
  }
  catch {
    return () => {}
  }
}
