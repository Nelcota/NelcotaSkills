import { useMemo } from 'react'

import { t } from '#shared/i18n'
import { SectionHeading } from '#shared/ui'

import {
  countByCategory,
  filterByCategory,
  filterSkills,
  indexSkills,
  listCategories,
} from '../catalog.service'
import type { SkillFilters, SkillSummary } from '../catalog.types'
import { useSkillFilters } from '../hooks/use-skill-filters'
import { CategoryFilter } from './category-filter'
import { EmptyCatalog } from './empty-catalog'
import { NoResults } from './no-results'
import { SearchField } from './search-field'
import { SkillGrid } from './skill-grid'

type SkillBrowserProps = {
  skills: readonly SkillSummary[]
}

/** Below this many skills a search box only adds noise. */
const MIN_SKILLS_TO_SEARCH = 2

const countResults = (count: number) => {
  if (count === 1) return t('catalog.resultsOne')

  return t('catalog.resultsOther', { count })
}

/** The search text is normalized once per catalog, so each keystroke only compares strings. */
const useMatches = (skills: readonly SkillSummary[], filters: SkillFilters) => {
  const index = useMemo(() => indexSkills(skills), [skills])
  const categories = useMemo(() => listCategories(skills), [skills])

  const matches = filterSkills(index, filters.query)
  // An old link may name a category that is gone: it shows everything instead of nothing.
  const category = categories.find((name) => name === filters.category) ?? null

  return {
    matches,
    category,
    counts: countByCategory(categories, matches),
    results: filterByCategory(matches, category),
  }
}

export const SkillBrowser = ({ skills }: SkillBrowserProps) => {
  const { filters, search, endSearch, pickCategory, expand, clear } = useSkillFilters()
  const { matches, category, counts, results } = useMatches(skills, filters)

  if (skills.length === 0) return <EmptyCatalog />

  const isFiltering = filters.query.trim().length > 0 || category !== null
  const hasSearch = skills.length >= MIN_SKILLS_TO_SEARCH

  return (
    <div className="flex flex-col gap-6">
      {hasSearch && (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
          <SearchField
            value={filters.query}
            onChange={search}
            onBlur={endSearch}
          />

          <CategoryFilter
            categories={counts}
            total={matches.length}
            selected={category}
            onSelect={pickCategory}
          />
        </div>
      )}

      {/* The filters already show the count; this says it out loud. */}
      <p
        className="sr-only"
        aria-live="polite"
      >
        {isFiltering && countResults(results.length)}
      </p>

      {results.length > 0 && (
        <SkillGrid
          skills={results}
          isExpanded={filters.isExpanded}
          onExpand={expand}
        />
      )}

      {results.length === 0 && (
        <NoResults
          query={filters.query}
          category={category}
          onClear={clear}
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
