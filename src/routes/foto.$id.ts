import { createFileRoute } from '@tanstack/react-router'

import { answerPhoto } from '#server/addresses'

export const Route = createFileRoute('/foto/$id')({
  server: { handlers: { GET: ({ request, params }) => answerPhoto(request, params.id) } },
})
