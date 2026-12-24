import type { DesktopConfig } from '@stacksjs/types'
import process from 'node:process'

/**
 * The SearchHQ Mac app: Craft native AppKit screens in `resources/native/` and
 * a menu-bar item. It has no local agent: the screens ask SearchHQ itself
 * (`GET /api/desktop/overview`) with the session kept in the Mac's Keychain.
 */
export default {
  macos: {
    appName: 'SearchHQ',
    bundleId: 'org.searchhq.desktop',
    icon: 'resources/assets/images/app-icon.png',
    // Where the app signs in. SEARCHHQ_URL points a development build elsewhere.
    url: process.env.SEARCHHQ_URL || 'https://searchhq.org',
    nativeScreens: ['Main', 'Settings', 'Tray'],
    statusItems: [{
      id: 'searchhq',
      icon: 'magnifyingglass',
      tooltip: 'SearchHQ',
      accessibilityLabel: 'SearchHQ status',
      popover: { screen: 'Tray', width: 320, height: 300 },
      menu: [
        { id: 'open-main', label: 'Open SearchHQ' },
        { id: 'settings', label: 'Settings...', shortcut: 'cmd+,' },
        { separator: true },
        { id: 'quit', label: 'Quit SearchHQ' },
      ],
    }],
    assets: { 'launch-lockup.png': 'resources/desktop/launch-lockup.png' },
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
