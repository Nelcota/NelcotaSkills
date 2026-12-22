/** What a catalog card shows about a skill. */
export type SkillSummary = {
  name: string
  description: string
  /** The plain title from showcase/pagina.md, or null. */
  headline: string | null
  /** The plain sentence from showcase/pagina.md, or null. */
  summary: string | null
  /** The group from showcase/pagina.md, or null. */
  category: string | null
  showcaseCount: number
}

/** A category offered as a filter, with how many skills of the current search are in it. */
export type CategoryCount = {
  category: string
  count: number
}

/** What narrows the catalog. It lives in the address, so Back, reload and a shared link keep it. */
export type SkillFilters = {
  query: string
  category: string | null
  /** Shows every match instead of the first few. */
  isExpanded: boolean
}

/** What the navbar menu needs on every page: a few skills and the one it shows off. */
export type SkillsMenuData = {
  skills: SkillSummary[]
  featured: SkillSummary | null
}

/** The skills with their search text, normalized once instead of on every keystroke. */
export type SearchIndex = {
  skills: readonly SkillSummary[]
  /** One entry per skill, in the same order. */
  texts: readonly string[]
}
