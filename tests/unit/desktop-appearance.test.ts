import { describe, expect, it } from 'bun:test'
import {
  defaultThemes,
  desktopTheme,
  paletteFor,
  selectAppearanceMode,
  selectedAppearanceMode,
  selectedTheme,
  selectTheme,
  themeOptions,
} from '../../resources/native/desktop/appearance'

/** A Craft host with storage, window messages and the app's pinned appearance, as the Mac app has. */
function withCraftHost(run: (host: { store: Map<string, string>, posted: Array<Record<string, unknown>>, pinned: string[] }) => void): void {
  const store = new Map<string, string>()
  const posted: Array<Record<string, unknown>> = []
  const pinned: string[] = []
  const previous = (globalThis as Record<string, any>).craft
  ;(globalThis as Record<string, any>).craft = {
    storage: {
      getSync: (key: string) => store.get(key) ?? null,
      setSync: (key: string, value: string) => { store.set(key, value) },
    },
    desktop: {
      post: (payload: Record<string, unknown>) => { posted.push(payload) },
      appearance: { set: (mode: string) => { pinned.push(mode) } },
    },
  }
  try {
    run({ store, posted, pinned })
  }
  finally {
    ;(globalThis as Record<string, any>).craft = previous
  }
}

describe('SearchHQ desktop appearance', () => {
  it('exposes the full 41-theme Rex catalog with SearchHQ violet defaults', () => {
    expect(defaultThemes).toEqual({ light: 'lavender-postcard', dark: 'velvet-dusk' })
    expect(themeOptions('light').length).toBe(14)
    expect(themeOptions('dark').length).toBe(27)
    expect(paletteFor('light', undefined).id).toBe('lavender-postcard')
    expect(paletteFor('dark', undefined).id).toBe('velvet-dusk')
  })

  it('persists light and dark theme choices independently', () => {
    const store = new Map<string, string>()
    const prevCraft = (globalThis as Record<string, any>).craft
    const posted: Array<Record<string, unknown>> = []
    ;(globalThis as Record<string, any>).craft = {
      storage: {
        getSync: (key: string) => store.get(key) ?? null,
        setSync: (key: string, val: string) => { store.set(key, val) },
      },
      desktop: {
        post: (payload: Record<string, unknown>) => { posted.push(payload) },
      },
    }
    try {
      expect(selectedTheme('light')).toBe('lavender-postcard')
      expect(selectedTheme('dark')).toBe('velvet-dusk')
      selectTheme('light', 'porcelain-morning')
      expect(selectedTheme('light')).toBe('porcelain-morning')
      expect(posted[0]).toMatchObject({ type: 'searchhq:theme', scheme: 'light', id: 'porcelain-morning' })
      expect(desktopTheme('light', 'porcelain-morning').pane.backgroundColor).toContain('color(display-p3')
    }
    finally {
      ;(globalThis as Record<string, any>).craft = prevCraft
    }
  })

  it('falls back to the default for an id it no longer knows, without touching the other scheme', () => {
    withCraftHost(({ store }) => {
      selectTheme('dark', 'abyssal-trench')
      for (const key of [...store.keys()].filter(key => store.get(key) === 'abyssal-trench'))
        store.set(key.replace('dark', 'light'), 'retired-theme-id')
      expect(selectedTheme('light')).toBe('lavender-postcard')
      expect(selectedTheme('dark')).toBe('abyssal-trench')
      expect(paletteFor('light', 'velvet-dusk').id).toBe('lavender-postcard')
    })
  })

  it('switches the open windows to a picked theme and repaints from the new palette', () => {
    withCraftHost(({ posted }) => {
      const before = desktopTheme('dark', selectedTheme('dark')).pane.backgroundColor
      selectTheme('dark', 'abyssal-trench')
      expect(posted.at(-1)).toMatchObject({ type: 'searchhq:theme', scheme: 'dark', id: 'abyssal-trench' })
      expect(desktopTheme('dark', selectedTheme('dark')).pane.backgroundColor).not.toBe(before)
    })
  })

  it('keeps a pinned Light or Dark mode and hands it to the Craft host, and System clears it', () => {
    withCraftHost(({ pinned }) => {
      expect(selectedAppearanceMode()).toBe('system')
      selectAppearanceMode('dark')
      expect(selectedAppearanceMode()).toBe('dark')
      selectAppearanceMode('system')
      expect(selectedAppearanceMode()).toBe('system')
      expect(pinned).toEqual(['dark', 'system'])
    })
  })
})
