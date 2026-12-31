import { createFileRoute } from '@tanstack/react-router'

import { answerLocalMail } from '#server/addresses'

export const Route = createFileRoute('/correio/$id')({
  server: { handlers: { GET: ({ params }) => answerLocalMail(params.id) } },
})
