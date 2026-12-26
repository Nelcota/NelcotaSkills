import { loadCatalog, renderMarkdown } from '#core'

import { findRelated, toDetail } from '../skill.service'
import type { SkillDetail } from '../skill.types'

/** Runs at build time for each prerendered /skills/<name> page, on the catalog read once. */
export const readSkillDetail = async (name: string): Promise<SkillDetail | null> => {
  const { skills, find } = await loadCatalog(process.env)
  const skill = find(name)

  if (skill === null) return null

  return toDetail(skill, renderMarkdown(skill.body), findRelated(skills, name))
}
