import { createMemoryConnectCodeStore } from '@stacksjs/hq/service'
import { hqServiceContract } from '@stacksjs/hq/testing'
import { createMemoryProjectStore, createSearchhqAdapter } from '../app/Hq/adapter'

// The HQ connect contract, against this service's adapter with in-memory
// stores: code issue, hashing at rest, approval with the confirmation code,
// single-use keys, expiry, project reuse, read-key refusal and the usage shape.
// The routes run the same adapter over the database (app/Hq/service.ts);
// tests/feature/hq-connect.test.ts covers that end to end.
hqServiceContract('searchhq', () => ({
  adapter: createSearchhqAdapter({
    projects: createMemoryProjectStore(),
    codes: createMemoryConnectCodeStore(),
    origin: () => 'https://searchhq.test',
    usage: async () => [{ meter: 'searches', used: 0, limit: 50_000 }],
  }),
  // A connect lands on the approver's current team.
  user: { id: 1, teamId: 1 },
}))
