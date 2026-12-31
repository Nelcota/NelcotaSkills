import { createFileRoute } from '@tanstack/react-router'

import { answerSkills } from '#server/addresses'

export const Route = createFileRoute('/api/skills/')({
  server: { handlers: { GET: ({ request }) => answerSkills(request) } },
})
