import { createFileRoute } from '@tanstack/react-router'

import { z } from '#contract'
import { LibraryFailed, LibraryPage } from '#modules/library'
import { getSkills } from '#modules/skill'
import { t } from '#shared/i18n'
import { buildAccountHead } from '#shared/seo'

const Page = () => {
  const { skill, ver, busca, tipo } = Route.useSearch()

  return (
    <LibraryPage
      skills={Route.useLoaderData()}
      open={skill}
      view={ver}
      query={busca}
      kind={tipo}
    />
  )
}

export const Route = createFileRoute('/minhas-skills')({
  validateSearch: z.object({
    skill: z.string().optional().catch(undefined),
    ver: z.enum(['favoritas', 'novidades']).optional().catch(undefined),
    tipo: z.enum(['new', 'updated']).optional().catch(undefined),
    busca: z.coerce.string().optional().catch(undefined),
  }),
  loader: () => getSkills(),
  head: () => buildAccountHead(t('library.title')),
  component: Page,
  errorComponent: LibraryFailed,
})
