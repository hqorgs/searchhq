/**
 * What /privacy and /terms say. Every statement describes what the code does:
 * change the behaviour and this together, and move `legalVersion` when the
 * meaning changes. Somebody signing up agrees to that version, and the date is
 * filed with their account (app/Listeners/Accounts/RecordTermsAcceptance.ts).
 */
export const legalVersion = '2026-12-25'

export interface LegalSection {
  heading: string
  body?: string[]
  points?: string[]
}

export const privacySections: LegalSection[] = [
  {
    heading: 'What we store about you',
    points: [
      'Your account: your name, your email address and a one-way hash of your password. We cannot read the password.',
      'Your sessions: one record for each browser you are signed in with, so you can stay signed in and sign out.',
      'Your team: who is in it, their roles and the invitations sent.',
      'The company, address and tax number your team fills in for its invoices, if it does. They are deleted with the team.',
      'An audit log of changes to projects, API keys, members, clusters and billing, with who made each change, when, and from which IP address. Your team\'s owners and admins can read it.',
    ],
  },
  {
    heading: 'What we store for your projects',
    points: [
      'The documents you index and the settings of your collections. We use them to answer your searches and for nothing else.',
      'Your API keys. The full key is shown once. Our own database keeps only a one-way hash of it and a short hint. The search engine keeps a copy of the key itself, because scoped keys and tenant tokens are signed with it, until you revoke it.',
      'The number of searches each project serves a day. We use it for your analytics, your plan\'s allowance and billing.',
      'The text, result count and duration of searches you run in the dashboard playground. We delete them after 90 days. The engine does not report the text of searches sent through the API, so we do not have it.',
      'What visitors search for in our search widget, if the owner of the site turns that on: the words, how many results there were and which were opened, counted by day. We store nothing about who searched, leave out searches with an email address in them, and delete the counts after 90 days.',
    ],
  },
  {
    heading: 'Cookies',
    body: [
      'Signing in sets a session cookie, and forms use a second one to stop other sites from submitting them. Both are needed for the site to work. We set no advertising or tracking cookies.',
      'Your browser also remembers your light or dark theme, that you have signed in before, the language you chose for code samples and your last few searches on this site. That stays in your browser.',
    ],
  },
  {
    heading: 'Who else handles it',
    points: [
      'Our servers and database run on infrastructure we rent from hosting providers.',
      'Cloudflare answers for our domain name and passes requests on to our servers.',
      'When you choose a password, we check whether it appears in known data breaches. Only the first five characters of its SHA-1 hash leave our server, never the password.',
      'When your team buys a paid plan, you pay on a page from Stripe. Stripe gets your team\'s name, the billing email address, what you pay for, and the card and billing details you enter there. We never see your full card number. Stripe keeps its own record of your payments after you delete your account.',
      'The email we send you goes through CommsHQ, a service we run ourselves.',
      'Errors and logs may go to the monitoring services we run ourselves.',
      'A dedicated cluster runs in your own cloud account. What it stores stays there.',
    ],
  },
  {
    heading: 'What we do not do',
    body: ['We do not sell your data, show advertising or use your documents to train models.'],
  },
  {
    heading: 'Changing or removing it',
    body: [
      'You can revoke keys and delete documents and collections at any time. Deleting a collection removes its documents from the engine.',
      'You can change your name and email address, download your account data and delete your account in the dashboard under Account. Deleting it also erases every team only you are in, with its projects, documents and keys. We keep that you agreed to our terms, and invoices that asked for money without your name on them. Backups made before that keep a copy for up to a year.',
    ],
  },
]

export const termsSections: LegalSection[] = [
  {
    heading: 'The service',
    body: [
      'SearchHQ hosts search on zig-search, an open-source engine. These terms cover the website, the dashboard, the shared pool and the API. The engine itself is under the MIT licence, and you may run it without us.',
    ],
  },
  {
    heading: 'Your account',
    points: [
      'Give a working email address, and keep your password and API keys to yourself.',
      'You are responsible for what is done with your account and keys. Revoke a key as soon as you think somebody else has it.',
      'Owners decide who is in a team and what they may do.',
    ],
  },
  {
    heading: 'Your data',
    body: [
      'What you index stays yours. You allow us to store and process it to run the service for you. Only index what you have the right to use. The privacy policy says what we keep.',
      'Keep your own copy of everything you index. A search index is not a backup.',
    ],
  },
  {
    heading: 'Fair use',
    body: ['Do not use the service to break the law, attack or overload it or anybody else, get around a plan\'s limits, or reach data that is not yours. We may suspend a project that does.'],
  },
  {
    heading: 'Plans and payment',
    points: [
      'The Free plan costs nothing, and its limits are on the pricing page.',
      'The pricing page states what each paid plan costs. Nothing is charged unless your team buys one.',
      'A paid plan renews every month until you cancel it. The first month costs only the part that is left of it, and each later one is charged on the 1st to the card you gave.',
      'Searches past a paid plan\'s allowance, and the hours your dedicated clusters run, are charged after the month at the rates on the pricing page.',
      'You can cancel at any time under Billing. The plan then ends with the month you have paid for.',
      'If a payment fails, the card is tried again over the next days. If that fails too, your team moves to the Free plan.',
      'A dedicated cluster runs in your own cloud account. Your cloud provider bills you for it.',
    ],
  },
  {
    heading: 'Availability and changes',
    body: [
      'We provide the service as it is and do not promise a level of uptime. The status page shows how it is doing.',
      'We may change the service or these terms. The date at the top says when they last changed.',
      'You may stop using the service at any time.',
    ],
  },
]
