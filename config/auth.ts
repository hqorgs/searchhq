import type { AuthConfig } from '@stacksjs/types'
import process from 'node:process'
import { env } from '@stacksjs/env'
import { legalVersion } from '../resources/data/legal'

const tokenExpiry = env.AUTH_TOKEN_EXPIRY || 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * **Authentication Configuration**
 *
 * This configuration defines all of your authentication options. Because Stacks is fully-typed,
 * you may hover any of the options below and the definitions will be provided. In case
 * you have any questions, feel free to reach out via Discord or GitHub Discussions.
 */
export default {
  /**
   * What goes with an account or a team that is deleted (app/Support/erase.ts).
   * Imported when it runs: that file reads the config this one is part of.
   */
  beforeUserDelete: async userId => (await import('../app/Support/erase')).beforeUserDelete(userId),

  /**
   * Whether the framework's account models load (Team, Referral, Subscriber,
   * Subscription, Site, ...). The auth routes are chosen separately, by
   * `STACKS_DEFAULT_ROUTES` - `false` here does not take `/login` down.
   */
  enabled: true,

  /**
   * The authentication guard to use for your application.
   */
  default: 'api',

  /**
   * The authentication guards available for your application.
   */
  guards: {
    api: {
      driver: 'token',
      provider: 'users',
    },
  },

  /**
   * The authentication providers available for your application.
   */
  providers: {
    users: {
      driver: 'database',
      table: 'users',
    },
  },

  /**
   * The username field used for authentication.
   */
  username: env.AUTH_USERNAME_FIELD || 'email',

  /**
   * The password field used for authentication.
   */
  password: env.AUTH_PASSWORD_FIELD || 'password',

  /**
   * Access-token expiry in milliseconds (default: 1 hour).
   *
   * Access tokens are deliberately short-lived: a leaked bearer (logs,
   * proxy, browser storage) is then usable for an hour, not a month. The
   * paired refresh token (`refreshTokenExpiry`) carries the long-lived
   * session and is rotated on use, so UX is unaffected.
   */
  tokenExpiry,

  /**
   * Refresh-token expiry in milliseconds (default: 30 days). This is the
   * long-lived credential exchanged for fresh access tokens.
   */
  refreshTokenExpiry: env.AUTH_REFRESH_TOKEN_EXPIRY || 30 * 24 * 60 * 60 * 1000,

  /**
   * Automatic logoff. Left unset, each of these follows the compliance
   * profile in config/compliance.ts: with one, a session ends after 15
   * minutes unused or 12 hours after sign-in, and remember-me cookies are
   * off; without one, none of them applies. A value set here wins, `0` and
   * `true` included.
   */
  // idleTimeout: 15 * 60 * 1000,
  // sessionLifetime: 12 * 60 * 60 * 1000,
  // rememberMe: false,

  /**
   * Record sign-ins, failed sign-ins, sign-outs, password, MFA, role,
   * permission, token and API key changes in the `security_events` table.
   * Left unset, it follows the compliance profile: on with one, off without.
   * On in production regardless: the dashboard hands out admin keys. Off
   * elsewhere because on SQLite (local and tests) an event written beside a
   * registration holds the database's one write lock long enough that the
   * next write times out ("database is locked"); production is Postgres.
   */
  securityEvents: env.APP_ENV === 'production',

  /**
   * Registration. Every account owner is a team: a new user gets a personal
   * team, with them as owner, in the registration's transaction, and
   * app/Listeners/Projects/CreateDefaultProject.ts gives it a first project.
   */
  registration: {
    personalTeams: true,
    /** What somebody signing up agrees to; app/Listeners/Accounts files that they did. */
    terms: { url: '/terms', privacyUrl: '/privacy', version: legalVersion },
  },

  /**
   * Email verification. Signing up mails a link to the address given; opening
   * it marks the address verified and lands on /email/verify, which says how
   * it went. Creating or rotating an API key needs a verified address
   * (`verified` in routes/api.ts), so a key is never issued to a mailbox
   * nobody has shown they read. A day is long enough for a link opened the
   * next morning; the page resends one when it has expired.
   */
  emailVerification: {
    expire: 24 * 60,
    redirectTo: '/email/verify',
    sendOnRegister: true,
  },

  /** Where the link in the new address's inbox ends: the page shows the new address. */
  emailChange: {
    redirectTo: '/dashboard/account',
  },

  /**
   * API keys (app/Support/apiKeys.ts). A key is sent in `X-SearchHQ-Key` or
   * as a bearer token. Search-only keys are `searchhq_pk_`, safe to publish in
   * a browser; admin and scoped keys are `searchhq_sk_` and stay on servers.
   * Only a SHA-256 of each key is stored.
   */
  apiKeys: {
    header: 'X-SearchHQ-Key',
    prefixes: { publishable: 'searchhq_pk_', secret: 'searchhq_sk_' },
    cacheTtlSeconds: 30,
    negativeCacheTtlSeconds: 30,
    usageFlushSeconds: 60,
  },

  /**
   * Team roles. `billing` manages the plan without admin rights over keys
   * and members. `managers` are the roles that invite people, change roles
   * and remove members: `members.manage` in config/searchhq.ts
   * `teamPermissions` (tests/feature/dashboard-pages.test.ts keeps the two equal).
   */
  teams: {
    roles: ['owner', 'admin', 'billing', 'member', 'viewer'],
    managers: ['owner', 'admin'],
    beforeDelete: async teamId => (await import('../app/Support/erase')).beforeTeamDelete(teamId),
  },

  /** Require built-in identity writes to commit with their model audit. */
  // identityAudit: true,

  /**
   * Who must have a second factor: `true` for every account, or
   * `{ roles: ['admin'] }` for the holders of those roles. An authenticator
   * app counts, and so does a passkey. An account that must have one and has
   * none is sent to /two-factor/setup after it signs in, and reaches nothing
   * else until it has one. Left unset, it follows the compliance profile:
   * required of everyone with one, of nobody without.
   */
  // mfa: { required: true },

  /**
   * What a new password must meet, at sign-up, a reset and a change:
   * `minLength` characters (8 to 255), not in a known data breach, and none
   * of the account's last `history` passwords (0 to 24, the current one
   * included). The breach check sends only the first five characters of the
   * password's SHA-1 hash to the range service, never the password, and lets
   * the password through when the service cannot answer. `breached` also
   * takes `{ endpoint, timeout }` to ask another range service. Left unset,
   * each follows the compliance profile: 12 characters, the breach check
   * and a history of 5 with one; 8, no check and no history without.
   */
  passwordPolicy: {
    minLength: 12,
    // Asks the range service only in production, so tests and local work,
    // which use well-known passwords, neither call out nor get refused.
    breached: env.APP_ENV === 'production',
    history: 5,
  },

  /**
   * The longest an API key may live from when it is made, in milliseconds.
   * A key made without an expiry is given one that far ahead, and no key
   * may be made or changed to outlive it. Keys made earlier keep working
   * until they are rotated, and `buddy compliance:check` counts them.
   * `false` for no maximum. Left unset, it follows the compliance profile:
   * 90 days with one, no maximum without.
   *
   * Not set for SearchHQ: customers embed search keys in sites and servers,
   * and a forced expiry would break every integration on a schedule. Keys
   * can still be given an expiry when made, and rotated (keys.manage).
   */
  // apiKeys: { maxLifetime: 90 * 24 * 60 * 60 * 1000 },

  /**
   * Passkey (WebAuthn) sign-in. Lets signed-in accounts enroll a passkey in
   * account settings and sign back in with Touch ID / Face ID / hardware keys
   * from `/login`.
   */
  passkeys: {
    enabled: true,
    name: 'SearchHQ',
  },

  /**
   * First-party browser-session policy. Lifetimes are absolute milliseconds.
   *
   * Matches our other HQ apps (BugHQ, etc.): 7-day baseline browser sessions,
   * 30-day sessions when "Remember me" is checked, and `/login` as the logout
   * destination for plain HTML form posts.
   */
  browserSession: {
    baselineLifetime: 7 * DAY_MS,
    rememberedLifetime: 30 * DAY_MS,
    withRefreshToken: true,
    logoutRedirect: '/login',
  },

  /**
   * OAuth 2.0 authorization server. This is separate from social sign-in,
   * where Stacks acts as a client of GitHub or another provider.
   *
   * Keep this disabled until the provider routes and persistence release gate
   * are complete. When enabled, the profile supports authorization code with
   * S256 PKCE and rotating refresh tokens. Set clientCredentials to true to
   * allow confidential machine clients to mint access-only tokens. Set
   * introspection to true to expose protected resource-server token
   * introspection. Set subjectEligibility when the app has disabled or
   * suspended account states beyond the existence of a users row. Implicit
   * and password grants are not supported.
   */
  oauthProvider: {
    enabled: false,
    issuer: env.APP_URL,
    clientCredentials: false,
    introspection: false,
    scopes: {},
    resources: {},
    clientTypes: ['confidential', 'public'],
    lifetimes: {
      authorizationRequest: 10 * 60 * 1000,
      authorizationCode: 10 * 60 * 1000,
      accessToken: tokenExpiry,
      refreshToken: env.AUTH_REFRESH_TOKEN_EXPIRY || 30 * 24 * 60 * 60 * 1000,
    },
    consent: {
      rememberFor: 0,
      view: 'auth/oauth/consent',
    },
  },

  /**
   * Browser cookie attributes shared by issuance and logout.
   *
   * Leave `maxAge` unset for framework browser sessions: their actual issued
   * token lifetime is authoritative. `secure` also defaults from APP_URL.
   */
  cookie: {
    name: 'auth-token',
    path: '/',
    sameSite: 'Lax',
    secure: !['', 'local', 'development', 'dev', 'test', 'testing']
      .includes(String(process.env.APP_ENV ?? process.env.NODE_ENV ?? '').toLowerCase()),
  },

  /**
   * The token abilities that are granted by default.
   */
  defaultAbilities: ['*'],

  /**
   * The token name used when creating new tokens.
   */
  defaultTokenName: 'auth-token',

  /**
   * Password reset configuration.
   */
  passwordReset: {
    /**
     * Token expiration time in minutes.
     * After this time, the reset link becomes invalid.
     *
     * @default 60
     */
    expire: env.AUTH_PASSWORD_RESET_EXPIRE ||60,

    /**
     * Throttle time in seconds between password reset requests.
     * Users must wait this long before requesting another reset email.
     *
     * @default 60
     */
    throttle: env.AUTH_PASSWORD_RESET_THROTTLE ||60,
  },

  /**
   * Magic-link (passwordless) sign-in. Off by default; parent-portal style
   * apps flip it on so low-friction audiences never need a password.
   */
  magicLink: {
    enabled: false,

    /**
     * Link expiration time in minutes.
     *
     * @default 15
     */
    expire: 15,

    /**
     * Render a "Continue" button instead of auto-submitting the consume
     * request on the interstitial page.
     *
     * @default false
     */
    confirmInteraction: false,

    /**
     * Where a consumed link lands when the send didn't say.
     *
     * @default '/'
     */
    redirectDefault: '/',
  },

  /**
   * The people who administer this application, by email. `./buddy
   * seed:admins` creates any missing account (verified, unknown password)
   * and grants each one `adminRole`. Grants only; safe on every deploy.
   *
   * @default []
   */
  admins: ['chris@stacksjs.com'],
} satisfies AuthConfig
