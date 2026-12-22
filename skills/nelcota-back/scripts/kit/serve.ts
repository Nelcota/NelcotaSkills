// Copied from kit/serve.ts by `bun run sync:kit`: edit the original, then run it again.

// A local file or folder is served over HTTP: fetch(), request interception and autofill need a real origin, not file://.

import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, type ServerResponse, type Server } from 'node:http'
import { extname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path'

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
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

export type Served = { url: string; close: () => Promise<void> }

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

// Serves the folder of a file (or the folder itself) and returns the URL of that file.
export const serveLocal = async (path: string): Promise<Served> => {
  const absolute = resolve(path)
  const isDirectory = statSync(absolute).isDirectory()
  const root = isDirectory ? absolute : resolve(absolute, '..')
  // Encoded per segment: "100%.html" or "a#b.html" in a URL would be a bad escape or a hash, not the file name.
  const entry = isDirectory ? '' : relative(root, absolute).split(sep).map(encodeURIComponent).join('/')
  const server = createServer((request, response) => {
    const decoded = parsePathname(request.url)
    const file = decoded === null ? null : fileFor(root, decoded)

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
