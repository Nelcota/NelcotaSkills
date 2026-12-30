import { createFileRoute } from '@tanstack/react-router'

import { HomePage } from '#modules/home'
import { getSkills } from '#modules/skill'
import { t } from '#shared/i18n'
import { buildPageHead } from '#shared/seo'

const Page = () => {
  return <HomePage skills={Route.useLoaderData()} />
}

export const Route = createFileRoute('/')({
  loader: () => getSkills(),
  head: () =>
    buildPageHead({
      path: '/',
      title: t('app.title'),
      description: t('app.description'),
    }),
  component: Page,
})
