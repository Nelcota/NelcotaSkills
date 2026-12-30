import { createFileRoute } from '@tanstack/react-router'

import { waitForConnection } from '#server/addresses'

export const Route = createFileRoute('/api/conectar/esperar')({
  server: { handlers: { POST: ({ request }) => waitForConnection(request) } },
})
