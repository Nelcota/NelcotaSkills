import { formatSize } from '#shared/format'
import { t } from '#shared/i18n'

import type { FolderEntry, RelatedSkill, SkillDetail, SkillFileEntry } from './skill.types'

/** The cards at the end of the page, in one row. */
const MAX_RELATED = 3

type SkillLike = {
  name: string
  description: string
  files: readonly SkillFileEntry[]
  page: Pick<SkillDetail, 'headline' | 'summary' | 'icon' | 'audit'> | null
}

type NeighborLike = {
  name: string
  description: string
  page: { headline: string; category: string | null; icon: SkillDetail['icon'] } | null
}

/** The other skills of the same category. A skill without one is related to none. */
export const findRelated = (skills: readonly NeighborLike[], name: string): RelatedSkill[] => {
  const category = skills.find((skill) => skill.name === name)?.page?.category ?? null

  if (category === null) return []

  return skills
    .filter((skill) => skill.name !== name && skill.page?.category === category)
    .slice(0, MAX_RELATED)
    .map(({ name: other, description, page }) => ({
      name: other,
      icon: page?.icon ?? null,
      headline: page?.headline ?? description,
    }))
}

/** SKILL.md first, then the remaining files in the path order the skill reader already sorted. */
const orderFiles = (files: readonly SkillFileEntry[]): SkillFileEntry[] => {
  const main = files.filter((file) => file.path === 'SKILL.md')
  const rest = files.filter((file) => file.path !== 'SKILL.md')

  return [...main, ...rest]
}

const sizeOf = (files: readonly SkillFileEntry[]) => {
  return files.reduce((total, file) => total + file.size, 0)
}

/** What a skill without showcase/pagina.md says about itself. */
const NO_PAGE = { headline: null, summary: null, icon: null, audit: null } as const

/** The folder at a glance: files at its root one by one, folders as one line each. */
export const listFolder = (files: readonly SkillFileEntry[]): FolderEntry[] => {
  const rootOf = (path: string) => path.replace(/\/.*$/, '/')

  const roots = new Set(orderFiles(files).map((file) => rootOf(file.path)))

  return [...roots].map((root) => {
    const inside = files.filter((file) => rootOf(file.path) === root)

    return {
      path: root,
      size: sizeOf(inside),
      count: root.endsWith('/') ? inside.length : null,
    }
  })
}

export const toDetail = (
  skill: SkillLike,
  html: string,
  related: RelatedSkill[],
): SkillDetail => {
  const { headline, summary, icon, audit } = skill.page ?? NO_PAGE
  const files = skill.files.map(({ path, size }) => ({ path, size }))

  return {
    name: skill.name,
    description: skill.description,
    headline,
    summary,
    icon,
    audit,
    related,
    html,
    files,
    totalSize: sizeOf(files),
  }
}

/** How many files and how big, as shown under every install command. */
export const skillTotals = (skill: SkillDetail) => {
  const size = formatSize(skill.totalSize)

  if (skill.files.length === 1) return t('skill.totalOne', { size })

  return t('skill.total', { count: skill.files.length, size })
}

/** What a visibility watcher reports about a marker on the page. */
type MarkerView = {
  inView: boolean
  entry?: { boundingClientRect: { top: number } } | undefined
}

/** True once a marker is on screen or scrolled past it, above the top of the screen. */
export const hasReached = (marker: MarkerView) => {
  if (marker.inView) return true

  if (marker.entry === undefined) return false

  return marker.entry.boundingClientRect.top < 0
}
