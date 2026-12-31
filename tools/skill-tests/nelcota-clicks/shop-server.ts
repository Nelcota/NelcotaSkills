// An app behind a login that remembers every write it received. On node:http: the tests' DOM replaces
// the Response that Bun.serve needs.

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'

const LOGIN = `<form method="post" action="/login"><input name="name" /><button>Enter</button></form>`

const ORDERS = `<!doctype html><title>Orders</title>
<button id="open">New order</button>
<dialog id="dialog"><p>New order</p><button id="save">Save order</button></dialog>
<button id="delete">Delete order</button>
<p id="said"></p>
<script>
  const at = (id) => document.getElementById(id)
  at('open').onclick = () => at('dialog').showModal()
  at('save').onclick = () => fetch('/orders', { method: 'POST', body: '{}' })
  at('delete').onclick = () => fetch('/orders/1', { method: 'DELETE' }).then(() => { at('said').textContent = 'Deleted' })
</script>`

const bodyOf = async (request: IncomingMessage) => {
  let body = ''

  for await (const chunk of request) body += String(chunk)

  return body
}

const signIn = async (request: IncomingMessage, response: ServerResponse) => {
  const isAna = new URLSearchParams(await bodyOf(request)).get('name') === 'ana'

  response.writeHead(303, {
    location: '/',
    ...(isAna ? { 'set-cookie': 'session=ana; HttpOnly' } : {}),
  })
  response.end()
}

export const serveShop = async () => {
  const writes: string[] = []

  const server = createServer((request, response) => {
    const { method = 'GET', url = '/' } = request

    if (method === 'POST' && url === '/login') {
      signIn(request, response).catch(() => response.destroy())

      return
    }

    if (method !== 'GET') writes.push(`${method} ${url}`)

    const isSignedIn = request.headers.cookie?.includes('session=ana') === true

    response.writeHead(200, { 'content-type': 'text/html' })
    response.end(isSignedIn ? ORDERS : LOGIN)
  })

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve)
  })

  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0

  return {
    url: `http://127.0.0.1:${port}/`,
    writes,
    close: () => {
      server.close()
      server.closeAllConnections()
    },
  }
}
