import type { MobileConfig } from '@stacksjs/types'
import process from 'node:process'
import { env } from '@stacksjs/env'

/**
 * Where the phone app signs in and reads its numbers: the production site,
 * as for the Mac app, unless MOBILE_URL points a build somewhere on purpose.
 * APP_URL is left out, since a local checkout's would ship a phone app that
 * talks to a dev server. A bare host gets https.
 */
export function mobileUrl(vars: { MOBILE_URL?: string }): string {
  const raw = String(vars.MOBILE_URL ?? '').trim() || 'https://searchhq.org'
  return (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).replace(/\/+$/, '')
}

const url = mobileUrl({ MOBILE_URL: process.env.MOBILE_URL })

/** SearchHQ violet: BRAND_TINT_HEX in resources/native/desktop/appearance.ts. */
const TINT = '#7c3aed'
// The canvases of the default themes, Lavender Postcard and Velvet Dusk, so
// launch and the first frame share a colour.
const BACKGROUND = '#f7f4fb'
const BACKGROUND_DARK = '#171122'
const ICON = 'resources/assets/images/app-icon-phone.png'

/** Each tab is its own screen file in resources/native/mobile. */
const nativeScreens = {
  '/': 'Status',
  '/settings': 'Settings',
} as const

const tabs = [
  { id: '/', title: 'Status', symbol: 'magnifyingglass.circle.fill' },
  { id: '/settings', title: 'Settings', symbol: 'gearshape.fill' },
]

const capabilities = {
  haptics: true,
  share: true,
  secureStorage: true,
  clipboard: true,
  localDatabase: true,
  deepLinks: true,
}

const splash = {
  accent: TINT,
  size: 96,
  shape: 'rounded',
} as const

export default {
  ios: {
    appName: env.APP_NAME ?? 'SearchHQ',
    bundleId: 'org.searchhq.mobile',
    version: '1.0.0',
    buildNumber: '1',
    deploymentTarget: '16.0',
    renderer: 'native',
    nativeScreensDir: 'resources/native/mobile',
    nativeScreens,
    tabs,
    url,
    appearance: 'system',
    darkMode: true,
    backgroundColor: BACKGROUND,
    backgroundColorDark: BACKGROUND_DARK,
    tintColor: TINT,
    appIcon: ICON,
    splash,
    orientations: ['portrait'],
    urlSchemes: ['searchhq'],
    privacy: {
      tracking: false,
      collectedDataTypes: [],
      accessedApiTypes: [
        {
          type: 'NSPrivacyAccessedAPICategoryUserDefaults',
          reasons: ['CA92.1'],
        },
      ],
    },
    capabilities,
  },
  android: {
    appName: env.APP_NAME ?? 'SearchHQ',
    packageName: 'org.searchhq.mobile',
    version: '1.0.0',
    versionCode: 1,
    minSdk: 26,
    targetSdk: 35,
    renderer: 'native',
    nativeScreensDir: 'resources/native/mobile',
    nativeScreens,
    tabs,
    url,
    appearance: 'system',
    darkMode: true,
    backgroundColor: BACKGROUND,
    backgroundColorDark: BACKGROUND_DARK,
    tintColor: TINT,
    appIcon: ICON,
    splash,
    urlSchemes: ['searchhq'],
    capabilities,
  },
} satisfies MobileConfig
