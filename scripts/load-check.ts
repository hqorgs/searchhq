#!/usr/bin/env bun
/**
 * Load check against a SearchHQ or zig-search target URL.
 * Validates p95 latency and zero failed requests at the requested RPS.
 *
 * Usage:
 *   bun run scripts/load-check.ts --url http://127.0.0.1:8108/health --rps 50 --duration 10 --max-p95-ms 250
 */

const args = process.argv.slice(2)
const get = (flag: string, fallback: string) => {
  const i = args.indexOf(flag)
  return i >= 0 && args[i + 1] ? args[i + 1]! : fallback
}

const url = get('--url', 'http://127.0.0.1:3000/api/demo/search?q=hopeman')
const rps = Math.max(1, Number(get('--rps', '20')) || 20)
const durationSec = Math.max(1, Number(get('--duration', '5')) || 5)
const maxP95Ms = Math.max(1, Number(get('--max-p95-ms', '250')) || 250)
// In the environment rather than the command line, where every process on the machine could read it.
const bearer = get('--key', process.env.LOAD_CHECK_KEY ?? '')
const requestTimeoutMs = Math.max(1000, maxP95Ms * 10)

if (/(?:^|\.)searchhq\.org$/.test(new URL(url).hostname)) {
  console.error('Refusing to load-test searchhq.org: its public endpoints are rate limited, so the run would measure the limiter and take capacity from visitors.')
  process.exit(2)
}

const totalRequests = rps * durationSec
const intervalMs = 1000 / rps
const latencies: number[] = []
let failures = 0

const headers: Record<string, string> = { Accept: 'application/json' }
if (bearer)
  headers.Authorization = `Bearer ${bearer}`

const pending: Promise<void>[] = []
const started = performance.now()

for (let i = 0; i < totalRequests; i++) {
  const targetAt = started + i * intervalMs
  const wait = targetAt - performance.now()
  if (wait > 1)
    await Bun.sleep(wait)

  pending.push((async () => {
    const t0 = performance.now()
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(requestTimeoutMs) })
      await res.text()
      if (!res.ok)
        failures++
      else
        latencies.push(performance.now() - t0)
    }
    catch {
      failures++
    }
  })())
}

await Promise.all(pending)
latencies.sort((a, b) => a - b)

const pct = (p: number) => latencies.length ? Number(latencies[Math.min(latencies.length - 1, Math.ceil((p / 100) * latencies.length) - 1)]!.toFixed(2)) : 0
const summary = {
  url,
  rps,
  durationSec,
  totalRequests,
  succeeded: latencies.length,
  failures,
  p50Ms: pct(50),
  p95Ms: pct(95),
  p99Ms: pct(99),
  maxP95Ms,
  passed: failures === 0 && pct(95) <= maxP95Ms,
}

console.log(JSON.stringify(summary, null, 2))
if (!summary.passed)
  process.exit(1)
