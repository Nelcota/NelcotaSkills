// A small shop on a real port: orders, their notes, a status, photos in two sizes and a map script. The rule that
// saves a note once is the one references/patterns.md gives.

import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { isRecord } from '#kit/result.ts'

import { removeDir } from '../remove-dir.ts'

type Order = {
  id: number
  customer: string
  status: string
  notes: Array<{ id: number; text: string }>
}
type Answer = { status: number; body: Order }
type AddNote = (request: IncomingMessage, order: Order, text: string) => Answer

const PATTERNS = fileURLToPath(
  new URL('../../../skills/nelcota-slow/references/patterns.md', import.meta.url),
)
const CUSTOMERS = [
  'Ana Lima',
  'Carlos Dias',
  'Paula Reis',
  'Pedro Melo',
  'Bruno Sá',
  'Marta Luz',
]
const LARGE = 200_000

// The first code block of a section.
export const patternOf = (title: string) => {
  const section =
    readFileSync(PATTERNS, 'utf8').split(`\n## ${title}\n`)[1]?.split('\n## ')[0] ?? ''
  const code = section.split('```js\n')[1]?.split('```')[0]

  if (code === undefined) throw new Error(`no code under "${title}"`)

  return code
}

const isAddNote = (value: unknown): value is AddNote => typeof value === 'function'

// The code of the page, run as it is written there.
const loadAddNote = async (): Promise<AddNote> => {
  const folder = mkdtempSync(join(tmpdir(), 'slow-server-'))
  const file = join(folder, 'notes.js')

  writeFileSync(file, `${patternOf('The same key on the server')}\nexport { addNote }`)

  const loaded: unknown = await import(pathToFileURL(file).href)

  await removeDir(folder)

  const addNote = isRecord(loaded) ? loaded['addNote'] : undefined

  if (!isAddNote(addNote)) throw new Error('the server code gives no addNote')

  return addNote
}

const readBody = async (request: IncomingMessage) => {
  const chunks: Buffer[] = []

  for await (const chunk of request) if (chunk instanceof Buffer) chunks.push(chunk)

  const text = Buffer.concat(chunks).toString()
  const body: unknown = text === '' ? {} : JSON.parse(text)

  return isRecord(body) ? body : {}
}

const send = (response: ServerResponse, type: string, body: string, status = 200) => {
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' })
  response.end(body)
}

const photo = (isSmall: boolean) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${isSmall ? 96 : 1600}" height="${isSmall ? 96 : 1600}"><rect width="100%" height="100%"/></svg><!--${'x'.repeat(isSmall ? 100 : LARGE)}-->`

const listen = (server: Server) =>
  new Promise<number>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()

      resolve(typeof address === 'object' && address !== null ? address.port : 0)
    })
  })

type Shop = { orders: Order[]; addNote: AddNote }

const answerOrder = async (shop: Shop, request: IncomingMessage, response: ServerResponse) => {
  const [, id, action] = /^\/api\/orders\/(\d+)(?:\/(\w+))?$/.exec(request.url ?? '') ?? []
  const order = shop.orders.find((one) => one.id === Number(id))

  if (order === undefined) {
    send(response, 'text/plain', 'not found', 404)

    return
  }

  const body = await readBody(request)

  if (action === 'status') order.status = String(body['status'])

  const answer =
    action === 'notes'
      ? shop.addNote(request, order, String(body['text']))
      : { status: 200, body: order }

  send(response, 'application/json', JSON.stringify(answer.body), answer.status)
}

const answerFile = (
  response: ServerResponse,
  { pathname, searchParams }: URL,
  html: string,
) => {
  if (pathname.startsWith('/photos/')) {
    send(response, 'image/svg+xml', photo(searchParams.has('width')))

    return
  }

  if (pathname === '/map.js') {
    send(response, 'text/javascript', 'globalThis.map = true')

    return
  }

  send(response, 'text/html; charset=utf-8', html)
}

export const serveOrders = async (html: string) => {
  const orders: Order[] = CUSTOMERS.map((customer, at) => ({
    id: at + 1,
    customer,
    status: 'open',
    notes: [],
  }))
  const shop: Shop = { orders, addNote: await loadAddNote() }

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost')

    if (url.pathname === '/api/orders') {
      const word = (url.searchParams.get('q') ?? '').toLowerCase()
      const found = orders.filter((order) => order.customer.toLowerCase().includes(word))

      send(response, 'application/json', JSON.stringify(found))

      return
    }

    if (url.pathname.startsWith('/api/')) {
      answerOrder(shop, request, response).catch(() => response.destroy())

      return
    }

    answerFile(response, url, html)
  })

  const port = await listen(server)

  return {
    url: `http://localhost:${String(port)}/`,
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}
