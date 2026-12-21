import { readSkills } from '../source/read-skills.ts'
import { resolveSkillsRoot } from '../source/skills-root.ts'
import { type Catalog, createCatalog, formatIssues } from './catalog.ts'

type Env = Readonly<Record<string, string | undefined>>

/** One read per skills folder for the whole build process. */
const builtCatalogs = new Map<string, Promise<Catalog>>()

const readCatalog = async (root: string): Promise<Catalog> => {
  const result = await readSkills(root)

  // The build validates the skills before it renders a page, so this only fails when a skill
  // changes on disk in between: worth stopping the build for.
  if (!result.ok) throw new Error(`Invalid skills:\n${formatIssues(result.issues)}`)

  return createCatalog(result.value)
}

const readCatalogOnce = (root: string) => {
  const cached = builtCatalogs.get(root)

  if (cached !== undefined) return cached

  const reading = readCatalog(root)

  builtCatalogs.set(root, reading)

  return reading
}

/**
 * The catalog every server function reads. A production build prerenders a page per skill and
 * each page asks for it, so the folder is read once and shared; development reads it again on
 * every call so an edited SKILL.md shows up without a restart.
 */
export const loadCatalog = (env: Env): Promise<Catalog> => {
  const root = resolveSkillsRoot(env)

  if (env['NODE_ENV'] !== 'production') return readCatalog(root)

  return readCatalogOnce(root)
}
