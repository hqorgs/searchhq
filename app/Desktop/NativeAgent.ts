import process from 'node:process'

const UPSTREAM = (process.env.SEARCHHQ_URL || 'https://searchhq.org').replace(/\/+$/, '')

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
  })
}

async function tryProxy(pathname: string, req: Request): Promise<Response | null> {
  try {
    const auth = req.headers.get('authorization') || req.headers.get('cookie')
    if (!auth)
      return null
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (req.headers.get('authorization'))
      headers.Authorization = req.headers.get('authorization')!
    if (req.headers.get('cookie'))
      headers.Cookie = req.headers.get('cookie')!
    const res = await fetch(`${UPSTREAM}${pathname}`, { headers, signal: AbortSignal.timeout(4000) })
    if (!res.ok)
      return null
    return new Response(await res.text(), {
      status: res.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
    })
  }
  catch {
    return null
  }
}

export default async function searchNativeAgent(req: Request): Promise<Response> {
  const url = new URL(req.url)
  const pathname = url.pathname

  if (req.method === 'GET' && pathname === '/api/desktop/status') {
    const upstream = await tryProxy(pathname, req)
    if (upstream)
      return upstream
    return json({
      app: 'SearchHQ',
      ok: true,
      overall: 'healthy',
      menuBarLabel: 'SearchHQ (Ready)',
      poolNamespaces: 0,
      clusters: [],
      activeAlertCount: 0,
      checkedAt: new Date().toISOString(),
    })
  }

  if (req.method === 'GET' && pathname === '/api/desktop/usage') {
    const upstream = await tryProxy(pathname, req)
    if (upstream)
      return upstream
    return json({
      monthlySearches: 0,
      overageCents: 0,
      activeClusters: 0,
      dedicatedHourlyCents: 0,
      updatedAt: new Date().toISOString(),
    })
  }

  if (req.method === 'GET' && pathname === '/api/desktop/alerts') {
    const upstream = await tryProxy(pathname, req)
    if (upstream)
      return upstream
    return json({ alerts: [] })
  }

  return json({ ok: false, error: `Not found: ${pathname}` }, 404)
}
