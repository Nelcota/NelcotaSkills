import type { CategoryCount, SearchIndex, SkillsMenuData, SkillSummary } from './catalog.types'

/** The menu lists this many skills; the rest are a click away in the catalog. */
const MAX_MENU_SKILLS = 4

type SkillLike = {
  name: string
  description: string
  showcases: readonly unknown[]
  page: { headline: string; summary: string; category: string | null } | null
}

export const toSummary = (skill: SkillLike): SkillSummary => ({
  name: skill.name,
  description: skill.description,
  headline: skill.page?.headline ?? null,
  summary: skill.page?.summary ?? null,
  category: skill.page?.category ?? null,
  showcaseCount: skill.showcases.length,
})

/** The skill the navbar menu shows off: the one with the most before and after examples. */
export const pickFeatured = (skills: readonly SkillSummary[]): SkillSummary | null => {
  const [first, ...rest] = skills

  if (first === undefined) return null

  return rest.reduce(
    (best, skill) => (skill.showcaseCount > best.showcaseCount ? skill : best),
    first,
  )
}

/** The few skills the navbar menu lists and the featured one, picked from the whole catalog. */
export const toMenu = (skills: readonly SkillSummary[]): SkillsMenuData => ({
  skills: skills.slice(0, MAX_MENU_SKILLS),
  featured: pickFeatured(skills),
})

/** Lowercases and strips accents, so "cobranca" finds "Cobrança". */
const normalize = (text: string) => {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/** The name, the description and the plain words of showcase/pagina.md, so pt-BR words find it too. */
const searchableText = (skill: SkillSummary) => {
  const words = [
    skill.name.replaceAll('-', ' '),
    skill.name,
    skill.description,
    skill.headline ?? '',
    skill.summary ?? '',
    skill.category ?? '',
  ]

  return normalize(words.join(' '))
}

/** Normalizes each skill's searchable text once, so typing only compares strings. */
export const indexSkills = (skills: readonly SkillSummary[]): SearchIndex => ({
  skills,
  texts: skills.map((skill) => searchableText(skill)),
})

/**
 * Keeps the skills that contain every word of the query, in their original order. An empty query
 * returns the same list, so nothing downstream sees a change.
 */
export const filterSkills = (index: SearchIndex, query: string): readonly SkillSummary[] => {
  const words = normalize(query)
    .split(/\s+/)
    .filter((word) => word.length > 0)

  if (words.length === 0) return index.skills

  return index.skills.filter((_, position) => {
    const text = index.texts[position] ?? ''

    return words.every((word) => text.includes(word))
  })
}

/** Every category in use, in alphabetical order. A new one needs only a skill that names it. */
export const listCategories = (skills: readonly SkillSummary[]): string[] => {
  const categories = skills.flatMap((skill) =>
    skill.category === null ? [] : [skill.category],
  )

  return [...new Set(categories)].toSorted((a, b) => a.localeCompare(b, 'pt-BR'))
}

/** How many of the matches are in each category, zero included, so the filters never jump around. */
export const countByCategory = (
  categories: readonly string[],
  matches: readonly SkillSummary[],
): CategoryCount[] => {
  return categories.map((category) => ({
    category,
    count: matches.filter((skill) => skill.category === category).length,
  }))
}

/** Keeps one category; null keeps them all. */
export const filterByCategory = (
  skills: readonly SkillSummary[],
  category: string | null,
): readonly SkillSummary[] => {
  if (category === null) return skills

  return skills.filter((skill) => skill.category === category)
}

const TAB_STEPS: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
}

/** Where the arrow, Home and End keys move the focus in a row of tabs, or null for other keys. */
export const nextTabIndex = (current: number, key: string, count: number): number | null => {
  if (count <= 0) return null

  if (key === 'Home') return 0

  if (key === 'End') return count - 1

  const step = TAB_STEPS[key]

  if (step === undefined) return null

  return (current + step + count) % count
}
