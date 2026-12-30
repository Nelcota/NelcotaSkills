import { createFileRoute } from '@tanstack/react-router'

import { z } from '#contract'
import { FreePage } from '#modules/free'
import { getSkills } from '#modules/skill'
import { t } from '#shared/i18n'
import { buildPageHead } from '#shared/seo'

const Page = () => {
  const { skill } = Route.useSearch()
  const navigate = Route.useNavigate()

  const choose = (name: string) =>
    navigate({ search: { skill: name }, replace: true, resetScroll: false })

  return (
    <FreePage
      skills={Route.useLoaderData()}
      asked={skill ?? null}
      onChoose={(name) => void choose(name)}
    />
  )
}

export const Route = createFileRoute('/gratis')({
  validateSearch: z.object({ skill: z.string().optional().catch(undefined) }),
  loader: () => getSkills(),
  head: () =>
    buildPageHead({
      path: '/gratis',
      title: t('app.pageTitle', { title: t('free.title') }),
      description: t('free.lead'),
    }),
  component: Page,
})
