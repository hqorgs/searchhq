import { describe, expect, it } from 'bun:test'
import {
  defaultThemes,
  desktopTheme,
  paletteFor,
  selectedTheme,
  selectTheme,
  themeOptions,
} from '../../resources/native/desktop/appearance'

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
})
