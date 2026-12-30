import { createFileRoute } from '@tanstack/react-router'

import { answerSkill } from '#server/addresses'

export const Route = createFileRoute('/api/skills/$name')({
  server: { handlers: { GET: ({ request, params }) => answerSkill(request, params.name) } },
})
