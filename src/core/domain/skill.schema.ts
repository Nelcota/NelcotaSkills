import { z } from 'zod'

import { MAX_SKILL_NAME_LENGTH, SKILL_NAME_PATTERN } from '#contract'

const MAX_DESCRIPTION_LENGTH = 1024

/** Codex shows the short description in its skill list, where longer text is cut. */
const MAX_SHORT_DESCRIPTION_LENGTH = 64

const HEX_COLOR = /^#[\dA-Fa-f]{6}$/

const requiredText = (field: string) => {
  return z
    .string({
      // `name:` with no value reads as null in YAML: the field is missing, not of the wrong type.
      error: (issue) =>
        issue.input === undefined || issue.input === null
          ? `${field} is required`
          : `${field} must be text`,
    })
    .trim()
    .min(1, `${field} is required`)
}

export const skillFrontmatterSchema = z.object({
  name: requiredText('name')
    .max(MAX_SKILL_NAME_LENGTH, `name must have at most ${MAX_SKILL_NAME_LENGTH} characters`)
    .regex(SKILL_NAME_PATTERN, 'name must use lowercase letters, digits and hyphens'),
  description: requiredText('description').max(
    MAX_DESCRIPTION_LENGTH,
    `description must have at most ${MAX_DESCRIPTION_LENGTH} characters`,
  ),
})

export const showcaseFrontmatterSchema = z.object({
  title: requiredText('title'),
  prompt: requiredText('prompt'),
})

export const pageFrontmatterSchema = z.object({
  headline: requiredText('headline'),
  summary: requiredText('summary'),
  category: requiredText('category').optional(),
})

/**
 * agents/openai.yaml, the metadata Codex reads beside SKILL.md: the name and line shown in its
 * skill list, and the prompt offered to start the skill, which must call it as $<name>.
 */
export const codexMetadataSchema = (name: string) => {
  const call = `$${name}`

  return z.object({
    interface: z.object(
      {
        display_name: requiredText('interface.display_name'),
        short_description: requiredText('interface.short_description').max(
          MAX_SHORT_DESCRIPTION_LENGTH,
          `interface.short_description must have at most ${MAX_SHORT_DESCRIPTION_LENGTH} characters`,
        ),
        brand_color: z
          .string()
          .regex(HEX_COLOR, 'interface.brand_color must be a #RRGGBB color')
          .optional(),
        default_prompt: requiredText('interface.default_prompt')
          .refine(
            (prompt) => prompt.includes(call),
            `interface.default_prompt must use ${call}`,
          )
          .optional(),
      },
      { error: 'interface is required' },
    ),
    policy: z
      .object({
        allow_implicit_invocation: z.boolean({
          error: 'policy.allow_implicit_invocation must be true or false',
        }),
      })
      .optional(),
  })
}
