import { createFileRoute } from '@tanstack/react-router'

import { CatalogPage, catalogSearchSchema, getCatalog } from '#modules/catalog'
import { t } from '#shared/i18n'
import { buildPageHead } from '#shared/seo'

const Home = () => {
  const skills = Route.useLoaderData()

  return <CatalogPage skills={skills} />
}

// Only the home page carries the whole catalog; the other pages get the menu from the root.
export const Route = createFileRoute('/')({
  validateSearch: catalogSearchSchema,
  loader: () => getCatalog(),
  head: () =>
    buildPageHead({ path: '/', title: t('app.title'), description: t('app.description') }),
  component: Home,
})
