import type { SkillIssue } from '../domain/result'
import type { Skill } from '../domain/skill.types'

/** Every skill of the site, read once, with a lookup by name for the skill pages. */
export type Catalog = {
  skills: readonly Skill[]
  find: (name: string) => Skill | null
}

/** Without a `product` block in its pagina.md a skill can be installed, but has no page to show. */
export const isOnSite = ({ page }: Skill) => page !== null && page.product !== null

export const createCatalog = (skills: readonly Skill[]): Catalog => {
  const byName = new Map(skills.map((skill) => [skill.name, skill]))

  return {
    skills,
    find: (name) => byName.get(name) ?? null,
  }
}

/** One line per problem, as the build prints them. */
export const formatIssues = (issues: readonly SkillIssue[]) => {
  return issues.map((issue) => `  ${issue.path}: ${issue.message}`).join('\n')
}
