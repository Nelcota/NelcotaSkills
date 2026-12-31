// Copied from kit/serve.ts by `bun run sync:kit`: edit the original, then run it again.

// A local file or folder is served over HTTP: fetch(), request interception and autofill need a real origin, not file://.

import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type ServerResponse, type Server } from 'node:http'
import { dirname, extname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

export type Served = { url: string; close: () => Promise<void> }

// Folders up the page may reach with ../: enough for a page in a subfolder, never the whole disk.
const MAX_UP = 4
const LEADS_UP = /(?:src|href|url|from|import)\s*[=(]?\s*["'(]?((?:\.\.\/)+)/g

// A malformed URL or escape (/img/100%.png) is a bad request, not a crash of the server.
const parsePathname = (rawUrl: string | undefined) => {
  try {
    return decodeURIComponent(new URL(rawUrl ?? '/', 'http://localhost').pathname)
  } catch {
    return null
  }
}

const fileFor = (root: string, decoded: string) => {
  const target = normalize(join(root, decoded))
  const inside = relative(root, target)

  if (inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) return null


  const file = existsSync(target) && statSync(target).isDirectory() ? join(target, 'index.html') : target

  return existsSync(file) && statSync(file).isFile() ? file : null
}

const answerText = (response: ServerResponse, status: number, text: string) => {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' })
  response.end(text)
}

const sendFile = (response: ServerResponse, file: string) => {
  response.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' })

  const stream = createReadStream(file)

  stream.on('error', () => {
    if (!response.headersSent) answerText(response, 500, 'read error')

    response.destroy()
  })
  stream.pipe(response)
}

const listen = (server: Server) =>
  new Promise<number>((resolvePort, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()

      resolvePort(typeof address === 'object' && address !== null ? address.port : 0)
    })
  })

const levelsUp = (page: string) => {
  if (!existsSync(page) || !statSync(page).isFile()) return 0


  const steps = [...readFileSync(page, 'utf8').matchAll(LEADS_UP)].map((match) => (match[1] ?? '').length / 3)

  return Math.min(MAX_UP, steps.reduce((deepest, step) => Math.max(deepest, step), 0))
}

// A page that loads ../css/base.css needs the folder above its own to be served too. Stops short of the disk's root.
const rootFor = (folder: string, page: string) => {
  let root = folder

  for (let left = levelsUp(page); left > 0 && dirname(dirname(root)) !== dirname(root); left -= 1) root = dirname(root)

  return root
}

// Serves the folder of a file (or the folder itself) and returns the URL of that file.
export const serveLocal = async (path: string): Promise<Served> => {
  const absolute = resolve(path)
  const isDirectory = statSync(absolute).isDirectory()
  const folder = isDirectory ? absolute : dirname(absolute)
  const root = rootFor(folder, isDirectory ? join(absolute, 'index.html') : absolute)
  // Encoded per segment: "100%.html" or "a#b.html" in a URL would be a bad escape or a hash, not the file name.
  const steps = relative(root, absolute).split(sep).map(encodeURIComponent).join('/')
  const entry = isDirectory && steps !== '' ? `${steps}/` : steps
  const server = createServer((request, response) => {
    const decoded = parsePathname(request.url)
    const file = decoded === null ? null : (fileFor(root, decoded) ?? fileFor(folder, decoded))

    if (decoded === null) return answerText(response, 400, 'bad request')

    if (file === null) return answerText(response, 404, 'not found')

    sendFile(response, file)
  })
  const port = await listen(server)

  return {
    url: `http://127.0.0.1:${String(port)}/${entry}`,
    close: () =>
      new Promise((done) => {
        server.close(() => done())
        server.closeAllConnections()
      }),
  }
}

// file:///page.html names no drive on Windows, and fileURLToPath throws on it.
const servedFile = (url: string) => {
  if (!url.startsWith('file:')) return null


  try {
    const path = fileURLToPath(new URL(url))

    return existsSync(path) ? path : null
  } catch {
    return null
  }
}

// A file:// page cannot load its modules nor fetch(): whatever they draw would be missing, and the audit would call
// clean a page it never saw. The file is served instead; any other address is left as it is.
export const servePage = async <Url extends string | null>(url: Url): Promise<{ url: Url | string; close: () => Promise<void> }> => {
  const path = url === null ? null : servedFile(url)

  if (url === null || path === null) return { url, close: () => Promise.resolve() }


  const { search, hash } = new URL(url)
  const served = await serveLocal(path)

  return { url: `${served.url}${search}${hash}`, close: served.close }
}
