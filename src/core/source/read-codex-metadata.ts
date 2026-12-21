import { join } from 'node:path'

import { fail, failMany, ok, type Result } from '../domain/result.ts'
import { codexMetadataSchema } from '../domain/skill.schema.ts'
import { readYaml } from '../runtime/frontmatter.ts'
import type { Place } from './place'
import { readRegularTextFile } from './read-regular-file.ts'

const METADATA_FILE = 'agents/openai.yaml'

/**
 * Checks the optional agents/openai.yaml that Codex reads beside SKILL.md. It is installed with
 * the skill and only Codex reads it, so a mistake there would go unnoticed everywhere else.
 */
export const readCodexMetadata = async (skill: Place, name: string): Promise<Result<null>> => {
  const path = `${skill.label}/${METADATA_FILE}`
  const text = await readRegularTextFile(join(skill.directory, METADATA_FILE))

  if (text === null) return ok(null)

  const yaml = readYaml(text)

  if (yaml === null) return fail(path, 'invalid YAML')

  const parsed = codexMetadataSchema(name).safeParse(yaml.data ?? {})

  if (!parsed.success) {
    return failMany(parsed.error.issues.map((issue) => ({ path, message: issue.message })))
  }

  return ok(null)
}
