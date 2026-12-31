import { readFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

// Serves the build as production would: the pages made ahead like infra/Caddyfile (files, folder
// indexes and the 404 and 500 pages), and the calls of the screens by the server of the build.
const DIST = resolve(import.meta.dir, '..', '..', 'dist')
const ROOT = join(DIST, 'client')
const HOST = '127.0.0.1'
const DEFAULT_PORT = 4173
const MAX_PORT = 65_535

/** PORT from the environment when it is a usable port; an empty or bad value keeps the default. */
export const readPort = (value: string | undefined) => {
  const port = Number.parseInt(value?.trim() ?? '', 10)

  if (!Number.isInteger(port) || port <= 0 || port > MAX_PORT) return DEFAULT_PORT

  return port
}

const PORT = readPort(process.env['PORT'])

const FALLBACK_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self'; media-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

const readBuiltCsp = () => {
  try {
    const snippet = readFileSync(join(DIST, 'csp.caddy'), 'utf8')
    const match = /^header Content-Security-Policy "([^"]+)"/m.exec(snippet)

    return match?.[1] ?? FALLBACK_CSP
  } catch {
    return FALLBACK_CSP
  }
}

const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': readBuiltCsp(),
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
}

/** What the server of the build answers. Everything else is a file. */
const SERVER_PATHS = ['/_serverFn/', '/api/', '/correio/', '/foto/'] as const

type SiteServer = { fetch: (request: Request) => Promise<Response> | Response }

const isSiteServer = (value: unknown): value is SiteServer => {
  return typeof value === 'object' && value !== null && 'fetch' in value
}

/** Null for a build tried without a database, as the tests of this file do. */
const loadSiteServer = async (): Promise<SiteServer | null> => {
  if (process.env['DATABASE_URL'] === undefined) return null

  const built: unknown = await import(join(DIST, 'server', 'server.js'))

  if (typeof built !== 'object' || built === null || !('default' in built)) return null

  return isSiteServer(built.default) ? built.default : null
}

const ALLOWED_METHODS = new Set(['GET', 'HEAD'])

const hasHiddenSegment = (segments: readonly string[]) => {
  return segments.some((segment) => segment.startsWith('.'))
}

const isContained = (root: string, candidate: string) => {
  const offset = relative(root, candidate)

  if (offset === '') return true

  return !isAbsolute(offset) && offset !== '..' && !offset.startsWith(`..${sep}`)
}

/** Resolves a request pathname inside `root`, rejecting traversal, null bytes and hidden files. */
export const resolveStaticPath = (root: string, pathname: string): string | null => {
  const decoded = decodeURIComponent(pathname)

  if (decoded.includes('\0') || decoded.includes('\\') || decoded.includes(':')) return null

  const segments = decoded.split('/').filter((segment) => segment.length > 0)

  if (hasHiddenSegment(segments)) return null

  const resolvedRoot = resolve(root)
  const candidate = resolve(resolvedRoot, ...segments)

  if (!isContained(resolvedRoot, candidate)) return null

  return candidate
}

const responseHeaders = (pathname: string): Record<string, string> => {
  const headers: Record<string, string> = { ...SECURITY_HEADERS }

  if (pathname === '/og.jpg') headers['Cross-Origin-Resource-Policy'] = 'cross-origin'

  return headers
}

/** The copies the build compressed, the best first, as `precompressed` in infra/Caddyfile. */
const COPIES = [
  { encoding: 'br', ending: '.br' },
  { encoding: 'zstd', ending: '.zst' },
  { encoding: 'gzip', ending: '.gz' },
] as const

/** The file, or the smallest copy of it that the browser reads. */
const answerFile = async (file: Bun.BunFile, request: Request, init: ResponseInit) => {
  const accepted = request.headers.get('accept-encoding') ?? ''

  for (const { encoding, ending } of COPIES) {
    const copy = Bun.file(`${file.name ?? ''}${ending}`)

    if (!accepted.includes(encoding) || !(await copy.exists())) continue

    const headers = new Headers(init.headers)

    headers.set('Content-Type', file.type)
    headers.set('Content-Encoding', encoding)
    headers.set('Vary', 'Accept-Encoding')

    return new Response(copy, { ...init, headers })
  }

  return new Response(file, init)
}

const findFile = async (pathname: string) => {
  const resolved = resolveStaticPath(ROOT, pathname)

  if (resolved === null) return null

  const candidates = [resolved, join(resolved, 'index.html'), `${resolved}.html`]

  for (const candidate of candidates) {
    if (!isContained(ROOT, candidate)) continue

    const file = Bun.file(candidate)

    if ((await file.exists()) && !candidate.endsWith(sep)) return file
  }

  return null
}

if (import.meta.main) {
  const site = await loadSiteServer()

  const server = Bun.serve({
    hostname: HOST,
    port: PORT,
    // A malformed address such as /%E0 makes decodeURIComponent throw, which shows the 500 page.
    error() {
      return new Response(Bun.file(join(ROOT, '500', 'index.html')), {
        status: 500,
        headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8' },
      })
    },
    async fetch(request) {
      const { pathname } = new URL(request.url)

      if (site !== null && SERVER_PATHS.some((path) => pathname.startsWith(path))) {
        return site.fetch(request)
      }

      if (!ALLOWED_METHODS.has(request.method)) {
        return new Response(null, { status: 405, headers: SECURITY_HEADERS })
      }

      const file = await findFile(pathname)

      if (file !== null) {
        return answerFile(file, request, { headers: responseHeaders(pathname) })
      }

      return new Response(Bun.file(join(ROOT, '404', 'index.html')), {
        status: 404,
        headers: SECURITY_HEADERS,
      })
    },
  })

  console.info(`Static build at http://${HOST}:${server.port}`)
}
