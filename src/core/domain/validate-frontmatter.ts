import type { z } from 'zod'

import { parseFrontmatter } from '../runtime/frontmatter.ts'
import { fail, failMany, ok, type Result } from './result.ts'

type Parsed<T> = {
  data: T
  body: string
}

/** Reads a Markdown file's frontmatter against a schema, one issue per invalid field. */
export const validateFrontmatter = <T>(
  path: string,
  text: string,
  schema: z.ZodType<T>,
): Result<Parsed<T>> => {
  const frontmatter = parseFrontmatter(text)

  if (frontmatter === null) return fail(path, 'missing or invalid YAML frontmatter')

  const parsed = schema.safeParse(frontmatter.data ?? {})

  if (!parsed.success) {
    return failMany(parsed.error.issues.map((issue) => ({ path, message: issue.message })))
  }

  return ok({ data: parsed.data, body: frontmatter.body })
}
