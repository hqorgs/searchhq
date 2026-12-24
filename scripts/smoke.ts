#!/usr/bin/env bun
/**
 * Ask a deployed SearchHQ whether it works, not only whether it answers: its
 * pages, its API, its database and its sign-in wall. Exits non-zero when any
 * check fails, which rolls the release back (.github/workflows/deploy.yml).
 *
 * Usage:
 *   bun run scripts/smoke.ts --url https://searchhq.org --api https://api.searchhq.org
 */
import process from 'node:process'

const args = process.argv.slice(2)
const flag = (name: string, fallback: string): string => {
  const at = args.indexOf(name)
  return (at >= 0 && args[at + 1] ? args[at + 1]! : fallback).replace(/\/+$/, '')
}
const site = flag('--url', 'http://localhost:3000')
const api = flag('--api', site)

/** A release can take a moment to warm up; a broken one stays broken. */
const ATTEMPTS = 5
const RETRY_MS = 4000

interface Check { name: string, run: () => Promise<string | null> }

const get = (url: string): Promise<Response> => fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(10_000) })

/** Null when healthy, else what is wrong. */
async function health(base: string): Promise<string | null> {
  const res = await get(`${base}/api/health`)
  const body = await res.json().catch(() => null) as { checks?: Record<string, string> } | null
  if (res.status !== 200)
    return `HTTP ${res.status} (${JSON.stringify(body?.checks ?? body)})`
  if (body?.checks?.database !== 'ok')
    return `database is ${body?.checks?.database ?? 'not reported'}`
  if (body.checks.search !== 'ok')
    console.log(`::warning::The search engine is ${body.checks.search}: accounts work, searches do not.`)
  return null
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
]

async function attempt(check: Check): Promise<string | null> {
  let problem: string | null = null
  for (let i = 0; i < ATTEMPTS; i++) {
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
