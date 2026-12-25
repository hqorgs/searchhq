#!/usr/bin/env bun
/**
 * Ask a deployed SearchHQ whether it works, not only whether it answers: its
 * pages, its API, its database, its search engine, its background jobs and its
 * sign-in wall. Exits non-zero when any check fails, which rolls a release back
 * (.github/workflows/deploy.yml) and reports an outage (uptime.yml).
 *
 * Usage:
 *   bun run scripts/smoke.ts --url https://searchhq.org --api https://api.searchhq.org --pool https://pool.searchhq.org
 */
import process from 'node:process'

const args = process.argv.slice(2)
const flag = (name: string, fallback: string): string => {
  const at = args.indexOf(name)
  return (at >= 0 && args[at + 1] ? args[at + 1]! : fallback).replace(/\/+$/, '')
}
const site = flag('--url', 'http://localhost:3000')
const api = flag('--api', site)
/** Where customers search. Without it search may be off, as it is in development. */
const pool = flag('--pool', '')
/** The release that must answer. */
const commit = flag('--commit', '')
/**
 * What /api/health said of search before the release. The engine is installed
 * apart from the app, so one that was down already says nothing about the
 * release, and putting that back would only hold up a fix.
 */
const before = flag('--search-before', '')
const searchWasDown = before !== '' && before !== 'ok'
const STARTED_AT = Date.now()

/** A release can take a moment to warm up; a broken one stays broken. */
const ATTEMPTS = 5
const RETRY_MS = 4000

interface Check { name: string, run: () => Promise<string | null>, attempts?: number }

const get = (url: string): Promise<Response> => fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(10_000) })

/** Null when healthy, else what is wrong. */
async function health(base: string): Promise<string | null> {
  const res = await get(`${base}/api/health`)
  const body = await res.json().catch(() => null) as { commit?: string | null, checks?: Record<string, string> } | null
  if (res.status !== 200)
    return `HTTP ${res.status} (${JSON.stringify(body?.checks ?? body)})`
  if (body?.checks?.database !== 'ok')
    return `database is ${body?.checks?.database ?? 'not reported'}`
  if (body.checks.cache !== undefined && body.checks.cache !== 'ok')
    return `the cache is ${body.checks.cache}`
  if (commit && !(body.commit && commit.startsWith(body.commit)))
    return `it runs ${body.commit ?? 'an unnamed commit'}, not ${commit.slice(0, 7)}`
  if (pool && body.checks.search !== 'ok') {
    const problem = `the search engine is ${body.checks.search}`
    if (!searchWasDown)
      return problem
    console.log(`::warning::${problem}, as it was before this release`)
  }
  return null
}

/** A job runs every minute. One since this check began shows that the scheduler and the queue worker of this release work. */
async function jobs(): Promise<string | null> {
  const body = await (await get(`${api}/api/health`)).json() as { jobs_ran_at?: string | null }
  return Date.parse(body.jobs_ran_at ?? '') >= Math.floor(STARTED_AT / 60_000) * 60_000 ? null : `the last background job ran at ${body.jobs_ran_at ?? 'no time on record'}`
}

/** Where customers' own pages search: it answers, asks for a key, and lets a page on another site read the answer. */
async function searchHost(): Promise<string | null> {
  const res = await fetch(`${pool}/v1/collections/smoke/search?q=smoke`, { headers: { Origin: 'https://example.com' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) })
  await res.arrayBuffer()
  if (res.status !== 401)
    return `HTTP ${res.status}, expected 401`
  return res.headers.get('access-control-allow-origin') === '*' ? null : 'pages on other sites may not read its answers'
}

async function status(url: string, expected: number): Promise<string | null> {
  const res = await get(url)
  await res.arrayBuffer()
  return res.status === expected ? null : `HTTP ${res.status}, expected ${expected}`
}

const checks: Check[] = [
  { name: 'home page', run: () => status(`${site}/`, 200) },
  { name: 'sign-in page', run: () => status(`${site}/login`, 200) },
  { name: 'dashboard asks for sign-in', run: () => status(`${site}/dashboard`, 302) },
  { name: 'hosted search elements', run: () => status(`${site}/searchhq-elements.js`, 200) },
  { name: 'health through the site', run: () => health(site) },
  { name: 'health on the API host', run: () => health(api) },
  { name: 'API asks for sign-in', run: () => status(`${api}/api/team`, 401) },
  { name: 'background jobs', run: jobs, attempts: 45 },
  ...(pool && !searchWasDown ? [{ name: 'search for customers', run: searchHost }] : []),
]

async function attempt(check: Check): Promise<string | null> {
  let problem: string | null = null
  for (let i = 0; i < (check.attempts ?? ATTEMPTS); i++) {
    if (i > 0)
      await Bun.sleep(RETRY_MS)
    problem = await check.run().catch((error: unknown) => error instanceof Error ? error.message : String(error))
    if (problem === null)
      return null
  }
  return problem
}

const results = await Promise.all(checks.map(async check => ({ name: check.name, problem: await attempt(check) })))
for (const { name, problem } of results)
  console.log(problem === null ? `ok    ${name}` : `::error::${name}: ${problem}`)
if (results.some(r => r.problem !== null))
  process.exit(1)
