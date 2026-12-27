import { useMemo, useRef, useState } from 'react'

import type { SkillPreview } from '#modules/showcase'
import { t } from '#shared/i18n'

import {
  countByCategory,
  filterByCategory,
  filterSkills,
  indexSkills,
  listCategories,
  pickFeatured,
} from '../catalog.service'
import type { SkillFilters, SkillSummary } from '../catalog.types'
import { useSkillFilters } from '../hooks/use-skill-filters'
import { CategoryFilter } from './category-filter'
import { EmptyCatalog } from './empty-catalog'
import { NoResults } from './no-results'
import { SearchField } from './search-field'
import { SkillCard } from './skill-card'
import { SkillKeys } from './skill-keys'
import { SkillLinks } from './skill-links'

type SkillBrowserProps = {
  skills: readonly SkillSummary[]
  previews: readonly SkillPreview[]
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

/** The skill last picked while it is among the results, else the one to offer first. */
const useShownSkill = (results: readonly SkillSummary[]) => {
  const [name, setName] = useState<string | null>(null)

  return {
    shown: results.find((skill) => skill.name === name) ?? pickFeatured(results),
    pick: setName,
  }
}

type ResultsProps = SkillBrowserProps & {
  filters: SkillFilters
  category: string | null
  onExpand: () => void
  onClear: () => void
}

/** The matches as keys, with the picked one in the card under them. */
const Results = (props: ResultsProps) => {
  const { skills, previews, filters, category, onExpand, onClear } = props

  const { shown, pick } = useShownSkill(skills)
  const cardRef = useRef<HTMLElement>(null)

  if (shown === null) {
    return (
      <NoResults
        query={filters.query}
        category={category}
        onClear={onClear}
      />
    )
  }

  const show = (name: string) => {
    pick(name)
    // On a phone the card may still be below the screen, and the key would seem to do nothing.
    cardRef.current?.scrollIntoView({ block: 'nearest' })
  }

  return (
    <>
      <SkillKeys
        skills={skills}
        shown={shown.name}
        onPick={show}
        isExpanded={filters.isExpanded}
        onExpand={onExpand}
      />

      <SkillCard
        ref={cardRef}
        skill={shown}
        preview={previews.find((preview) => preview.name === shown.name) ?? null}
      />
    </>
  )
}

export const SkillBrowser = ({ skills, previews }: SkillBrowserProps) => {
  const { filters, search, endSearch, pickCategory, expand, clear } = useSkillFilters()
  const { matches, category, counts, results } = useMatches(skills, filters)

  if (skills.length === 0) return <EmptyCatalog />

  const isFiltering = filters.query.trim().length > 0 || category !== null

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 md:mb-5 md:gap-2.5">
        <CategoryFilter
          categories={counts}
          total={matches.length}
          selected={category}
          onSelect={pickCategory}
        />

        {skills.length >= MIN_SKILLS_TO_SEARCH && (
          <SearchField
            value={filters.query}
            onChange={search}
            onBlur={endSearch}
          />
        )}
      </div>

      {/* The filters already show the count; this says it out loud. */}
      <p
        className="sr-only"
        aria-live="polite"
      >
        {isFiltering && countResults(results.length)}
      </p>

      <Results
        skills={results}
        previews={previews}
        filters={filters}
        category={category}
        onExpand={expand}
        onClear={clear}
      />

      <SkillLinks skills={skills} />
    </>
  )
}
