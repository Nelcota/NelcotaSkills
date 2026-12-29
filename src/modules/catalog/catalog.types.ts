import type { SkillFinding, SkillHighlight, SkillIcon, SkillNews } from '#contract'

/** What the catalog shows about a skill, on the dock and in the card over it. */
export type SkillSummary = {
  name: string
  description: string
  /** The plain title from showcase/pagina.md, or null. */
  headline: string | null
  /** The plain sentence from showcase/pagina.md, or null. */
  summary: string | null
  /** The few words from showcase/pagina.md, or null. */
  tagline: string | null
  /** The group from showcase/pagina.md, or null. */
  category: string | null
  icon: SkillIcon | null
  /** What it found in a real example, or null: the card then shows the example itself. */
  finding: SkillFinding | null
  /** Named in showcase/pagina.md as the one to offer where there is room for a single skill. */
  isFeatured: boolean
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
}

/** A skill as the menu names it. */
export type MenuSkill = Pick<SkillSummary, 'name' | 'icon' | 'tagline'>

/** The skills of one category. Those without one come under null. */
export type SkillGroup = {
  category: string | null
  skills: MenuSkill[]
}

/** What the navbar menu and the footer need on every page. */
export type SkillsMenuData = {
  groups: SkillGroup[]
  /** The one skill to offer first, or null with an empty catalog. */
  featured: Pick<SkillSummary, 'name' | 'headline'> | null
}

/** The skills with their search text, normalized once instead of on every keystroke. */
export type SearchIndex = {
  skills: readonly SkillSummary[]
  /** One entry per skill, in the same order. */
  texts: readonly string[]
}

export type HighlightCard = SkillHighlight & { name: string }

export type NewsItem = SkillNews & { name: string }

/** What the home page shows besides the examples, resolved at build time. */
export type HomeData = {
  skills: SkillSummary[]
  highlights: HighlightCard[]
  news: NewsItem[]
}
