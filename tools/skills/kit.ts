import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { SkillIssue } from '#core'

/** Where a skill keeps its copy of the kit: inside the folder, since the install copies only it. */
const KIT_FOLDER = join('scripts', 'kit')

export type KitCopy = {
  skill: string
  file: string
  /** Absolute path of the copy inside the skill. */
  target: string
  /** What the copy must hold: the header, then the original. */
  expected: string
}

const header = (file: string) => {
  return `// Copied from kit/${file} by \`bun run sync:kit\`: edit the original, then run it again.\n\n`
}

const listFiles = async (directory: string) => {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => [])

  return entries
    .filter(
      (entry) =>
        entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts'),
    )
    .map((entry) => entry.name)
    .sort()
}

/** The skills that use the kit: the ones with a scripts/kit/ folder. */
const kitSkills = async (skillsRoot: string) => {
  const entries = await readdir(skillsRoot, { withFileTypes: true }).catch(() => [])
  const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  const uses = await Promise.all(
    folders.map(async (name) => {
      const found = await readdir(join(skillsRoot, name, KIT_FOLDER)).catch(() => null)

      return found === null ? [] : [name]
    }),
  )

  return uses.flat().sort()
}

const SKILL_IMPORT = /from\s+'(?:\.{1,2}\/)+kit\/([\w-]+\.ts)'/g
const KIT_IMPORT = /from\s+'\.\/([\w-]+\.ts)'/g

const importsIn = (source: string, pattern: RegExp) =>
  [...source.matchAll(pattern)].map((match) => match[1] ?? '')

/** The kit files the skill's own scripts import. */
const importedBySkill = async (skillsRoot: string, skill: string) => {
  const scripts = join(skillsRoot, skill, 'scripts')
  const entries = await readdir(scripts, { recursive: true, withFileTypes: true })
  const own = entries.filter(
    (entry) =>
      entry.isFile() &&
      entry.name.endsWith('.ts') &&
      entry.parentPath !== join(skillsRoot, skill, KIT_FOLDER),
  )
  const sources = await Promise.all(
    own.map((entry) => readFile(join(entry.parentPath, entry.name), 'utf8')),
  )

  return sources.flatMap((source) => importsIn(source, SKILL_IMPORT))
}

/** Those files and the ones they import, in turn: what the skill needs to run. */
const withDependencies = (kit: ReadonlyMap<string, string>, roots: readonly string[]) => {
  const needed = new Set<string>()
  const queue = [...roots]

  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    const source = kit.get(file)

    if (source === undefined || needed.has(file)) continue

    needed.add(file)
    queue.push(...importsIn(source, KIT_IMPORT))
  }

  return [...needed].sort()
}

/** Every copy the skills must hold, with its exact text: only the kit files each one uses. */
export const planKitCopies = async (
  kitRoot: string,
  skillsRoot: string,
): Promise<KitCopy[]> => {
  const files = await listFiles(kitRoot)
  const sources = await Promise.all(files.map((file) => readFile(join(kitRoot, file), 'utf8')))
  const kit = new Map(files.map((file, index) => [file, sources[index] ?? '']))
  const skills = await kitSkills(skillsRoot)
  const copies = await Promise.all(
    skills.map(async (skill) => {
      const needed = withDependencies(kit, await importedBySkill(skillsRoot, skill))

      return needed.map((file) => ({
        skill,
        file,
        target: join(skillsRoot, skill, KIT_FOLDER, file),
        expected: header(file) + (kit.get(file) ?? ''),
      }))
    }),
  )

  return copies.flat()
}

type ExtraFile = { skill: string; file: string; target: string; isCopy: boolean }

/** Files in a scripts/kit/ folder that the skill does not use, or that the kit never had. */
const extraFiles = async (skillsRoot: string, copies: readonly KitCopy[]) => {
  const planned = new Set(copies.map((copy) => copy.target))
  const skills = await kitSkills(skillsRoot)
  const found = await Promise.all(
    skills.map(async (skill) => {
      const folder = join(skillsRoot, skill, KIT_FOLDER)
      const files = (await listFiles(folder)).filter((file) => !planned.has(join(folder, file)))

      return Promise.all(
        files.map(async (file): Promise<ExtraFile> => {
          const target = join(folder, file)
          const isCopy = (await readFile(target, 'utf8')).startsWith(header(file))

          return { skill, file, target, isCopy }
        }),
      )
    }),
  )

  return found.flat()
}

/** Copies no script of the skill needs any more. Only files with the kit's header: the rest is someone's work. */
export const unusedKitCopies = async (skillsRoot: string, copies: readonly KitCopy[]) => {
  const extra = await extraFiles(skillsRoot, copies)

  return extra.filter((file) => file.isCopy).map((file) => file.target)
}

const extraIssue = ({ skill, file, isCopy }: ExtraFile): SkillIssue => ({
  path: `skills/${skill}/scripts/kit/${file}`,
  message: isCopy
    ? 'is not used by the skill: run bun run sync:kit'
    : 'is not a copy of kit/: remove it, or move it out of scripts/kit/',
})

/** A copy that differs from the kit, or a file the skill does not use: run sync:kit to fix it. */
export const findKitDrift = async (
  kitRoot: string,
  skillsRoot: string,
): Promise<SkillIssue[]> => {
  const copies = await planKitCopies(kitRoot, skillsRoot)
  const contents = await Promise.all(
    copies.map((copy) => readFile(copy.target, 'utf8').catch(() => null)),
  )
  const drifted = copies.flatMap((copy, index): SkillIssue[] => {
    if (contents[index] === copy.expected) return []

    return [
      {
        path: `skills/${copy.skill}/scripts/kit/${copy.file}`,
        message: `differs from kit/${copy.file}: run bun run sync:kit`,
      },
    ]
  })

  return [...drifted, ...(await extraFiles(skillsRoot, copies)).map(extraIssue)]
}
