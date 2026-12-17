import type { DesktopConfig } from '@stacksjs/types'

/**
 * The SearchHQ Mac app: Craft native AppKit screens in `resources/native/`
 * with a macOS menu-bar cluster status item and embedded local agent API.
 */
export default {
  macos: {
    appName: 'SearchHQ',
    bundleId: 'org.searchhq.desktop',
    agent: true,
    nativeScreens: ['Main', 'Status', 'Usage', 'Alerts'],
    window: { width: 1100, height: 720, minWidth: 720, minHeight: 480 },
    menuBar: {
      enabled: true,
      title: 'SearchHQ',
      statusEndpoint: '/api/desktop/status',
      refreshIntervalSeconds: 30,
      items: [
        { label: 'Cluster Status', screen: 'Status' },
        { label: 'Usage & Quotas', screen: 'Usage' },
        { label: 'Alerts', screen: 'Alerts' },
      ],
    },
  },
} satisfies DesktopConfig
