import { t } from '#shared/i18n'
import { SectionHeading } from '#shared/ui'

import type { SkillSummary } from '../catalog.types'
import { useSkillSearch } from '../hooks/use-skill-search'
import { EmptyCatalog } from './empty-catalog'
import { NoResults } from './no-results'
import { SearchField } from './search-field'
import { SkillCard } from './skill-card'

type SkillBrowserProps = {
  skills: readonly SkillSummary[]
}

/** Below this many skills a search box only adds noise. */
const MIN_SKILLS_TO_SEARCH = 2

const countResults = (count: number) => {
  if (count === 1) return t('catalog.resultsOne')

  return t('catalog.resultsOther', { count })
}

const SkillGrid = ({ skills }: SkillBrowserProps) => {
  const isSingle = skills.length === 1

  return (
    <ul className={isSingle ? 'grid' : 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'}>
      {skills.map((skill) => (
        <li key={skill.name}>
          <SkillCard
            skill={skill}
            isWide={isSingle}
          />
        </li>
      ))}
    </ul>
  )
}

export const SkillBrowser = ({ skills }: SkillBrowserProps) => {
  const { query, setQuery, results, isSearching } = useSkillSearch(skills)

  if (skills.length === 0) return <EmptyCatalog />

  const hasResults = results.length > 0

  if (skills.length < MIN_SKILLS_TO_SEARCH) return <SkillGrid skills={skills} />

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchField
          value={query}
          onChange={setQuery}
        />

        <p
          className="text-note text-text-muted"
          aria-live="polite"
        >
          {isSearching && countResults(results.length)}
        </p>
      </div>

      {hasResults && <SkillGrid skills={results} />}

      {!hasResults && (
        <NoResults
          query={query}
          onClear={() => setQuery('')}
        />
      )}
    </div>
  )
}

type CatalogSectionProps = SkillBrowserProps

export const CatalogSection = ({ skills }: CatalogSectionProps) => {
  return (
    <section
      id="skills"
      aria-labelledby="skills-title"
      className="mx-auto max-w-page scroll-mt-6 px-6 pt-32"
    >
      <SectionHeading
        id="skills-title"
        title={t('catalog.sectionTitle')}
        hint={t('catalog.sectionHint')}
      />

      <div className="mt-12">
        <SkillBrowser skills={skills} />
      </div>
    </section>
  )
}
