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
    icon: 'resources/assets/images/app-icon.png',
    agent: {
      entry: 'app/Desktop/NativeAgent.ts',
      appRoutes: false,
      port: 47909,
    },
    nativeScreens: ['Main', 'Settings', 'Status', 'Usage', 'Alerts'],
    assets: { sidebar: 'resources/desktop/sidebar', 'launch-lockup.png': 'resources/desktop/launch-lockup.png' },
    window: {
      width: 1100,
      height: 720,
      minWidth: 720,
      minHeight: 480,
      titlebarStyle: 'transparent',
      trafficLights: [16, 16],
    },
  },
} satisfies DesktopConfig
