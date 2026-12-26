import { useMemo, useState } from 'react'

import { t } from '#shared/i18n'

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
import { SkillList } from './skill-list'
import { SkillPanel } from './skill-panel'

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

/** The skill the pointer or the focus last came to, or the first one of the list. */
const useShownSkill = (results: readonly SkillSummary[]) => {
  const [name, setName] = useState<string | null>(null)

  return {
    shown: results.find((skill) => skill.name === name) ?? results[0] ?? null,
    see: setName,
  }
}

type ResultsProps = SkillBrowserProps & {
  filters: SkillFilters
  category: string | null
  onExpand: () => void
  onClear: () => void
}

/** The matches, with the one under the pointer or the focus in the panel beside them. */
const Results = ({ skills, filters, category, onExpand, onClear }: ResultsProps) => {
  const { shown, see } = useShownSkill(skills)

  if (shown === null) {
    return (
      <NoResults
        query={filters.query}
        category={category}
        onClear={onClear}
      />
    )
  }

  return (
    <>
      <SkillList
        skills={skills}
        shown={shown.name}
        onSee={see}
        isExpanded={filters.isExpanded}
        onExpand={onExpand}
      />

      <SkillPanel skill={shown} />
    </>
  )
}

export const SkillBrowser = ({ skills }: SkillBrowserProps) => {
  const { filters, search, endSearch, pickCategory, expand, clear } = useSkillFilters()
  const { matches, category, counts, results } = useMatches(skills, filters)

  if (skills.length === 0) return <EmptyCatalog />

  const isFiltering = filters.query.trim().length > 0 || category !== null

  return (
    <>
      <CategoryFilter
        categories={counts}
        total={matches.length}
        selected={category}
        onSelect={pickCategory}
      />

      <div className="stage p-3.5 xl:min-h-160 xl:p-9 xl:pr-114">
        {skills.length >= MIN_SKILLS_TO_SEARCH && (
          <SearchField
            value={filters.query}
            onChange={search}
            onBlur={endSearch}
          />
        )}

        {/* The filters already show the count; this says it out loud. */}
        <p
          className="sr-only"
          aria-live="polite"
        >
          {isFiltering && countResults(results.length)}
        </p>

        <Results
          skills={results}
          filters={filters}
          category={category}
          onExpand={expand}
          onClear={clear}
        />
      </div>
    </>
  )
}
