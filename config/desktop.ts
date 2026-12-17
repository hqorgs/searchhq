import type { DesktopConfig } from '@stacksjs/types'

/**
 * The SearchHQ Mac app: Craft native AppKit screens in `resources/native/`
 * with a macOS menu-bar cluster status item (configured in `config/searchhq.ts`)
 * and embedded local agent API (`app/Desktop/Agent.ts`).
 */
export default {
  macos: {
    appName: 'SearchHQ',
    bundleId: 'org.searchhq.desktop',
    agent: true,
    nativeScreens: ['Main', 'Status', 'Usage', 'Alerts'],
    window: { width: 1100, height: 720, minWidth: 720, minHeight: 480 },
  },
} satisfies DesktopConfig
