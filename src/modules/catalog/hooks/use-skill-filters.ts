import { useHydrated, useNavigate, useSearch } from '@tanstack/react-router'
import { useState } from 'react'

import type { SkillFilters } from '../catalog.types'

const NO_FILTERS: SkillFilters = { query: '', category: null, isExpanded: false }

/** The filters in the address. The page was built without any, so they apply after hydration. */
const useAddressFilters = (): SkillFilters => {
  const isHydrated = useHydrated()
  const search = useSearch({ strict: false })

  if (!isHydrated) return NO_FILTERS

  return {
    query: search.busca ?? '',
    category: search.tema ?? null,
    isExpanded: search.todas === true,
  }
}

/**
 * The catalog filters, kept in the address so they survive opening a skill and coming back. While
 * the field has the focus its own text leads: the address follows a moment later, and waiting for
 * it would drop letters and move the caret.
 */
export const useSkillFilters = () => {
  const navigate = useNavigate()
  const address = useAddressFilters()
  const [draft, setDraft] = useState<string | null>(null)

  const filters: SkillFilters = { ...address, query: draft ?? address.query }

  // Replaces the entry, so Back leaves the catalog instead of undoing letters one by one.
  const apply = (change: Partial<SkillFilters>) => {
    const next = { ...filters, isExpanded: false, ...change }

    navigate({
      to: '/',
      search: {
        busca: next.query === '' ? undefined : next.query,
        tema: next.category ?? undefined,
        todas: next.isExpanded ? true : undefined,
      },
      hash: true,
      replace: true,
      resetScroll: false,
      hashScrollIntoView: false,
    }).catch(reportError)
  }

  return {
    filters,
    search: (query: string) => {
      setDraft(query)
      apply({ query })
    },
    endSearch: () => setDraft(null),
    pickCategory: (category: string | null) => apply({ category }),
    expand: () => apply({ isExpanded: true }),
    clear: () => {
      setDraft(null)
      apply(NO_FILTERS)
    },
  }
}
