import { join } from 'node:path'

import { ok, type Result } from '../domain/result.ts'
import { pageFrontmatterSchema } from '../domain/skill.schema.ts'
import type { SkillPage } from '../domain/skill.types'
import { validateFrontmatter } from '../domain/validate-frontmatter.ts'
import type { Place } from './place'
import { readRegularTextFile } from './read-regular-file.ts'

const PAGE_FILE = 'pagina.md'

/** Reads showcase/<skill>/pagina.md, the optional plain-language headline of the skill page. */
export const readPage = async (showcase: Place): Promise<Result<SkillPage | null>> => {
  const path = `${showcase.label}/${PAGE_FILE}`
  const text = await readRegularTextFile(join(showcase.directory, PAGE_FILE))

  if (text === null) return ok(null)

  const header = validateFrontmatter(path, text, pageFrontmatterSchema)

  if (!header.ok) return header

  const { headline, summary, category } = header.value.data

  return ok({ headline, summary, category: category ?? null })
}
