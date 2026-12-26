import { createFileRoute, notFound } from '@tanstack/react-router'

import { skillPath } from '#contract'
import { getShowcases, ShowcaseSection } from '#modules/showcase'
import { getSkill, SkillPage } from '#modules/skill'
import { t } from '#shared/i18n'
import { buildPageHead } from '#shared/seo'

const SkillRoute = () => {
  const { skill, showcases } = Route.useLoaderData()

  const hasShowcase = showcases.length > 0

  return (
    <SkillPage
      skill={skill}
      showcase={hasShowcase && <ShowcaseSection showcases={showcases} />}
    />
  )
}

export const Route = createFileRoute('/skills/$name')({
  loader: async ({ params }) => {
    const data = { name: params.name }
    const [skill, showcases] = await Promise.all([getSkill({ data }), getShowcases({ data })])

    if (skill === null) throw notFound()

    return { skill, showcases }
  },
  head: ({ loaderData }) => {
    if (loaderData === undefined) return {}

    const { skill } = loaderData

    return buildPageHead({
      path: skillPath(skill.name),
      title: t('skill.pageTitle', { name: skill.name }),
      description: skill.summary ?? skill.description,
    })
  },
  component: SkillRoute,
})
