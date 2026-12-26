import type {
  CategoryCount,
  SearchIndex,
  SkillGroup,
  SkillsMenuData,
  SkillSummary,
} from './catalog.types'

/** The menu and the footer name this many skills of each category; the catalog has the rest. */
const MAX_GROUP_SKILLS = 6

type SkillLike = {
  name: string
  description: string
  files: readonly { size: number }[]
  showcases: readonly unknown[]
  page: Pick<
    SkillSummary,
    'category' | 'icon' | 'isFeatured' | 'headline' | 'summary' | 'tagline'
  > | null
}

/** What a skill without showcase/pagina.md says about itself. */
const NO_PAGE = {
  headline: null,
  summary: null,
  tagline: null,
  category: null,
  icon: null,
  isFeatured: false,
} as const

export const toSummary = (skill: SkillLike): SkillSummary => {
  const { headline, summary, tagline, category, icon, isFeatured } = skill.page ?? NO_PAGE

  return {
    name: skill.name,
    description: skill.description,
    headline,
    summary,
    tagline,
    category,
    icon,
    isFeatured,
    showcaseCount: skill.showcases.length,
    fileCount: skill.files.length,
    size: skill.files.reduce((total, file) => total + file.size, 0),
  }
}

/** The skill to offer where there is room for one: the one marked so, else the best shown. */
export const pickFeatured = (skills: readonly SkillSummary[]): SkillSummary | null => {
  const marked = skills.find((skill) => skill.isFeatured)

  if (marked !== undefined) return marked

  const [first, ...rest] = skills

  if (first === undefined) return null

  return rest.reduce(
    (best, skill) => (skill.showcaseCount > best.showcaseCount ? skill : best),
    first,
  )
}

/** The categories with their skills, those without a category in a last group. */
export const groupSkills = (skills: readonly SkillSummary[]): SkillGroup[] => {
  const groups = [...listCategories(skills), null].map((category) => ({
    category,
    skills: skills
      .filter((skill) => skill.category === category)
      .map(({ name, icon, tagline }) => ({ name, icon, tagline }))
      .slice(0, MAX_GROUP_SKILLS),
  }))

  return groups.filter((group) => group.skills.length > 0)
}

/** Only what the menu shows, so every page does not carry the whole catalog. */
export const toMenu = (skills: readonly SkillSummary[]): SkillsMenuData => {
  const featured = pickFeatured(skills)

  return {
    groups: groupSkills(skills),
    featured: featured === null ? null : { name: featured.name, headline: featured.headline },
  }
}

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
    skill.tagline ?? '',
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

/** Where the audits at the top of the page are: which one, and how many rows it has closed. */
export type AuditFrame = {
  scene: number
  fixed: number
}

/** A finished audit stays this many steps on screen, and a new one waits one before it starts. */
const HOLD_STEPS = 3

/** The next step: one more row closed, a moment on the finished audit, then the next audit. */
export const nextFrame = (frame: AuditFrame, rowCounts: readonly number[]): AuditFrame => {
  const rows = rowCounts[frame.scene] ?? 0

  if (frame.fixed < rows + HOLD_STEPS) return { ...frame, fixed: frame.fixed + 1 }

  return { scene: (frame.scene + 1) % Math.max(rowCounts.length, 1), fixed: -1 }
}
