import { POOL_URL, shellQuote } from './searchCurl'

/**
 * The docs write a request once, as HTTP. This turns it into the same request
 * for a terminal, JavaScript and Python. tests/feature/docs-samples.test.ts
 * runs every one of them against a real engine.
 */
export interface SampleRequest {
  method: string
  path: string
  headers: Record<string, string>
  body: string
}

export type SampleLanguage = 'http' | 'curl' | 'javascript' | 'python'

export const SAMPLE_LANGUAGES: Array<{ id: SampleLanguage, label: string }> = [
  { id: 'http', label: 'HTTP' },
  { id: 'curl', label: 'curl' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'python', label: 'Python' },
]

const REQUEST_LINE = /^(GET|PUT|POST|PATCH|DELETE) (\/\S+)$/
const NDJSON = 'application/x-ndjson'

/** A sample's requests: a request line, headers, an optional blank line, a body up to the next request. */
export function requestsIn(code: string): SampleRequest[] {
  const requests: SampleRequest[] = []
  let inBody = false
  for (const line of code.split('\n')) {
    const start = REQUEST_LINE.exec(line)
    const header = /^([\w-]+): (.+)$/.exec(line)
    const current = requests.at(-1)
    if (start) {
      requests.push({ method: start[1]!, path: start[2]!, headers: {}, body: '' })
      inBody = false
    }
    else if (current && !inBody && header) {
      current.headers[header[1]!] = header[2]!
    }
    else if (current) {
      inBody = true
      current.body += `${line}\n`
    }
  }
  return requests.map(request => ({ ...request, body: request.body.trim() }))
}

/** A request that needs a node's own key goes to a node the reader runs. */
function addressOf(request: SampleRequest): string {
  const own = Object.values(request.headers).some(value => value.includes('$ZIG_SEARCH_ADMIN_KEY'))
  return `${own ? 'http://localhost:8108' : POOL_URL}${request.path}`
}

const isLines = (request: SampleRequest) => request.headers['Content-Type'] === NDJSON

/** The documents of a body with one on each line, or the one value it is. */
const documentsOf = (request: SampleRequest): unknown[] => request.body.split('\n').map(line => JSON.parse(line))

function headersOf(request: SampleRequest): Array<[string, string]> {
  const typed = !request.body || Object.keys(request.headers).some(name => name.toLowerCase() === 'content-type')
  return Object.entries(typed ? request.headers : { ...request.headers, 'Content-Type': 'application/json' })
}

interface Syntax {
  key: (name: string) => string
  text: (value: string) => string
  word: (value: boolean | null) => string
}

const quoted = (value: string) => `'${JSON.stringify(value).slice(1, -1).replaceAll('\\"', '"').replaceAll('\'', '\\\'')}'`
const JAVASCRIPT: Syntax = { key: name => /^[a-z_$][\w$]*$/i.test(name) ? name : quoted(name), text: quoted, word: String }
const PYTHON: Syntax = { key: name => JSON.stringify(name), text: value => JSON.stringify(value), word: value => value === null ? 'None' : value ? 'True' : 'False' }

/** A value as source code, on one line where it is short enough. */
function literal(value: unknown, syntax: Syntax, indent: string, width = 76): string {
  if (typeof value === 'string')
    return syntax.text(value)
  if (value === null || typeof value === 'boolean')
    return syntax.word(value)
  if (typeof value !== 'object')
    return String(value)
  const list = Array.isArray(value)
  const [open, close] = list ? ['[', ']'] : syntax === JAVASCRIPT ? ['{ ', ' }'] : ['{', '}']
  const write = (inner: string, room: number) => list
    ? value.map(entry => literal(entry, syntax, inner, room))
    : Object.entries(value!).map(([name, entry]) => `${syntax.key(name)}: ${literal(entry, syntax, inner, room)}`)
  const line = `${open}${write(indent, Infinity).join(', ')}${close}`
  if (line.length + indent.length <= width)
    return line
  const inner = `${indent}${syntax === PYTHON ? '    ' : '  '}`
  return `${open.trim()}\n${write(inner, width).map(entry => `${inner}${entry},\n`).join('')}${indent}${close.trim()}`
}

function curl(request: SampleRequest): string {
  // Double quotes let the shell put the key in.
  const headers = headersOf(request).map(([name, value]) => `-H "${name}: ${value}"`)
  // Without --data-binary, curl takes the line breaks out.
  const body = request.body ? [`${isLines(request) ? '--data-binary' : '-d'} ${shellQuote(request.body)}`] : []
  return [`curl -X ${request.method} ${shellQuote(addressOf(request))}`, ...headers, ...body].join(' \\\n  ')
}

const KEY = /\$([A-Z_]+)/

function javascript(request: SampleRequest): string {
  const value = (text: string) => KEY.test(text) ? `\`${text.replace(KEY, '${process.env.$1}')}\``.replace(/^`\$\{([\w.]+)\}`$/, '$1') : quoted(text)
  const headers = headersOf(request).map(([name, text]) => `    ${JAVASCRIPT.key(name)}: ${value(text)},\n`).join('')
  const body = !request.body
    ? ''
    : isLines(request)
      ? `  body: ${literal(documentsOf(request), JAVASCRIPT, '  ')}.map(doc => JSON.stringify(doc)).join('\\n'),\n`
      : `  body: JSON.stringify(${literal(JSON.parse(request.body), JAVASCRIPT, '  ')}),\n`
  return `fetch(${quoted(addressOf(request))}, {\n  method: '${request.method}',\n  headers: {\n${headers}  },\n${body}})`
}

function python(request: SampleRequest): string {
  const value = (text: string) => KEY.test(text) ? `f"${text.replace(KEY, '{os.environ[\'$1\']}')}"`.replace(/^f"\{(.+)\}"$/, '$1') : JSON.stringify(text)
  // `json=` sets the content type itself.
  const headers = Object.entries(request.headers).map(([name, text]) => `        ${JSON.stringify(name)}: ${value(text)},\n`).join('')
  const body = !request.body
    ? ''
    : isLines(request)
      ? `    data="\\n".join(json.dumps(doc) for doc in ${literal(documentsOf(request), PYTHON, '    ')}),\n`
      : `    json=${literal(JSON.parse(request.body), PYTHON, '    ')},\n`
  return `requests.${request.method.toLowerCase()}(\n    ${JSON.stringify(addressOf(request))},\n    headers={\n${headers}    },\n${body})`
}

/** The sample in every language, or null when it is not made of requests alone. */
export function samplesFor(code: string): Record<SampleLanguage, string> | null {
  const requests = requestsIn(code)
  if (!requests.length || !REQUEST_LINE.test(code.split('\n')[0]!))
    return null
  const last = requests.length - 1
  return {
    http: code,
    curl: requests.map(curl).join('\n\n'),
    javascript: requests.map((request, idx) => idx === last
      ? `const response = await ${javascript(request)}\nconsole.log(await response.json())`
      : `await ${javascript(request)}`).join('\n\n'),
    python: [
      [...(requests.some(isLines) ? ['import json'] : []), 'import os', '', 'import requests'].join('\n'),
      ...requests.map((request, idx) => idx === last ? `response = ${python(request)}\nprint(response.json())` : python(request)),
    ].join('\n\n'),
  }
}
