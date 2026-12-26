import type { SkillAudit, SkillIcon } from '#contract'

export type SkillFileEntry = {
  path: string
  size: number
}

/** A line of the folder listing: a file at its root, or a whole folder with what it holds. */
export type FolderEntry = SkillFileEntry & {
  /** How many files are inside, or null for a file. */
  count: number | null
}

/** Another skill of the same category. */
export type RelatedSkill = {
  name: string
  icon: SkillIcon | null
  headline: string
}

/** Everything the skill page shows, resolved at build time. */
export type SkillDetail = {
  name: string
  description: string
  /** Plain-language title and line for the top of the page, when the skill has them. */
  headline: string | null
  summary: string | null
  icon: SkillIcon | null
  /** What a real run of the skill found and fixed, when its page tells. */
  audit: SkillAudit | null
  related: RelatedSkill[]
  /** SKILL.md body rendered to HTML. */
  html: string
  files: SkillFileEntry[]
  totalSize: number
}
