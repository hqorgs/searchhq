import type { MobileConfig } from '@stacksjs/types'
import { env } from '@stacksjs/env'

export default {
  ios: {
    appName: env.APP_NAME ?? 'SearchHQ',
    bundleId: 'org.searchhq.mobile',
    version: '1.0.0',
    buildNumber: '1',
    deploymentTarget: '16.0',
    url: env.APP_URL,
    darkMode: true,
    backgroundColor: '#0a0a0a',
    orientations: ['portrait'],
    capabilities: {
      haptics: true,
      share: true,
      secureStorage: true,
      clipboard: true,
      localDatabase: true,
    },
  },
  android: {
    appName: env.APP_NAME ?? 'SearchHQ',
    packageName: 'org.searchhq.mobile',
    version: '1.0.0',
    versionCode: 1,
    url: env.APP_URL,
    darkMode: true,
    backgroundColor: '#0a0a0a',
    capabilities: {
      haptics: true,
      share: true,
      secureStorage: true,
      clipboard: true,
      localDatabase: true,
    },
  },
} satisfies MobileConfig
