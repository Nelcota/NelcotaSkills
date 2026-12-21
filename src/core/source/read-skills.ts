import { readdir } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

import { failMany, ok, type Result, type SkillIssue } from '../domain/result.ts'
import type { Skill } from '../domain/skill.types'
import { readSkill } from './read-skill.ts'

const listFolders = async (root: string) => {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])

  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right, 'en'))
}

/** The examples sit beside the skills folder, in showcase/<skill>/, so installing skips them. */
export const showcaseRootOf = (skillsRoot: string) => join(dirname(skillsRoot), 'showcase')

/** Examples whose skill folder is gone would never reach a page. */
const findOrphans = async (showcaseRoot: string, skills: readonly string[]) => {
  const label = basename(showcaseRoot)
  const folders = await listFolders(showcaseRoot)
  const known = new Set(skills)

  return folders
    .filter((folder) => !known.has(folder))
    .map((folder): SkillIssue => ({
      path: `${label}/${folder}`,
      message: 'has no skill folder',
    }))
}

/**
 * Reads every skill in the folder, sorted by name. A missing or empty folder has no skills.
 * Every problem is reported at once, so one run shows all that needs fixing.
 */
export const readSkills = async (root: string): Promise<Result<Skill[]>> => {
  const showcaseRoot = showcaseRootOf(root)
  const skillsLabel = basename(root)
  const showcaseLabel = basename(showcaseRoot)
  const folders = await listFolders(root)
  const results = await Promise.all(
    folders.map((folder) =>
      readSkill(
        { directory: join(root, folder), label: `${skillsLabel}/${folder}` },
        { directory: join(showcaseRoot, folder), label: `${showcaseLabel}/${folder}` },
      ),
    ),
  )
  const issues = [
    ...results.flatMap((result) => (result.ok ? [] : result.issues)),
    ...(await findOrphans(showcaseRoot, folders)),
  ]

  if (issues.length > 0) return failMany(issues)

  return ok(results.flatMap((result) => (result.ok ? [result.value] : [])))
}
