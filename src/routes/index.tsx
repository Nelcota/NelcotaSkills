import { createFileRoute } from '@tanstack/react-router'

import { CatalogPage, catalogSearchSchema, getHome } from '#modules/catalog'
import { getFeaturedShowcases } from '#modules/showcase'
import { t } from '#shared/i18n'
import { buildPageHead } from '#shared/seo'

const Home = () => {
  const { home, examples } = Route.useLoaderData()

  return (
    <CatalogPage
      home={home}
      examples={examples}
    />
  )
}

// Only the home page carries the whole catalog; the other pages get the menu from the root.
export const Route = createFileRoute('/')({
  validateSearch: catalogSearchSchema,
  loader: async () => {
    const [home, examples] = await Promise.all([getHome(), getFeaturedShowcases()])

    return { home, examples }
  },
  head: () =>
    buildPageHead({ path: '/', title: t('app.title'), description: t('app.description') }),
  component: Home,
})
