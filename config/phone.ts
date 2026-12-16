import type { PhoneConfig } from '@stacksjs/types'
import { env } from '@stacksjs/env'

/**
 * **Phone Configuration**
 *
 * This configuration defines your phone/voice service options.
 * Disabled by default — set `enabled: true` when configuring telephony.
 */
export default {
  enabled: false,

  provider: 'connect',

  instance: {
    alias: env.CONNECT_INSTANCE_ALIAS || 'searchhq-phone',
    inboundCallsEnabled: true,
    outboundCallsEnabled: true,
  },

  phoneNumbers: [],

  notifications: {
    incomingCall: {
      enabled: false,
      channels: ['email'],
    },
    missedCall: {
      enabled: false,
      channels: ['email'],
    },
    voicemail: {
      enabled: false,
      channels: ['email'],
    },
  },

  voicemail: {
    enabled: false,
    transcription: false,
    maxDurationSeconds: 120,
    greeting: `Thank you for calling ${env.APP_NAME || 'Searchhq'}. Please leave a message after the tone and we will get back to you as soon as possible.`,
  },

  forwarding: {
    enabled: false,
    rules: [],
  },

  businessHours: {
    timezone: 'UTC',
    schedule: [],
  },
} satisfies PhoneConfig
