import { createFileRoute } from '@tanstack/react-router'

import { startConnection } from '#server/addresses'

export const Route = createFileRoute('/api/conectar/pedir')({
  server: { handlers: { POST: ({ request }) => startConnection(request) } },
})
