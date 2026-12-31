import { createFileRoute, notFound } from '@tanstack/react-router'

import { skillPath } from '#contract'
import { getSkills, SkillPage } from '#modules/skill'
import { t } from '#shared/i18n'
import { buildPageHead } from '#shared/seo'

const Page = () => {
  const { name } = Route.useParams()

  return (
    <SkillPage
      skills={Route.useLoaderData()}
      name={name}
    />
  )
}

export const Route = createFileRoute('/skills/$name')({
  loader: async ({ params }) => {
    const skills = await getSkills()

    if (!skills.some((skill) => skill.name === params.name)) throw notFound()

    return skills
  },
  head: ({ loaderData, params }) => {
    const skill = loaderData?.find(({ name }) => name === params.name)

    if (skill === undefined) return {}

    return buildPageHead({
      path: skillPath(skill.name),
      title: t('app.pageTitle', { title: skill.title }),
      description: skill.line,
    })
  },
  component: Page,
})
