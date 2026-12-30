import { z } from 'zod'

import {
  HIGHLIGHT_ARTS,
  MAX_SKILL_NAME_LENGTH,
  SKILL_ICONS,
  SKILL_NAME_PATTERN,
} from '#contract'

const MAX_DESCRIPTION_LENGTH = 1024

/** Codex shows the short description in its skill list, where longer text is cut. */
const MAX_SHORT_DESCRIPTION_LENGTH = 64

/** The menu shows the tagline beside the name, on one line. */
const MAX_TAGLINE_LENGTH = 32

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
  caption: requiredText('caption').nullable().default(null),
})

/** `columns: [Eixo, O que saiu da linha, Desvio]` */
const auditColumnsSchema = z
  .tuple(
    [
      requiredText('audit.columns item'),
      requiredText('audit.columns place'),
      requiredText('audit.columns result'),
    ],
    { error: 'audit.columns needs three texts' },
  )
  .transform(([item, place, result]) => ({ item, place, result }))

/** `- [label-x, Título da tabela, −4 px, 0 px]` */
const auditRowSchema = z
  .tuple(
    [
      requiredText('audit.rows item'),
      requiredText('audit.rows place'),
      requiredText('audit.rows before'),
      requiredText('audit.rows after'),
    ],
    { error: 'audit.rows needs four texts in each row' },
  )
  .transform(([item, place, before, after]) => ({ item, place, before, after }))

const wholeNumber = (field: string) =>
  z.int({ error: `${field} must be a whole number` }).min(0)

const auditSchema = z.object({
  columns: auditColumnsSchema,
  rows: z.array(auditRowSchema, { error: 'audit.rows is required' }).min(1),
  count: z
    .object({
      before: wholeNumber('audit.count.before'),
      after: wholeNumber('audit.count.after'),
      label: requiredText('audit.count.label'),
    })
    .nullable()
    .default(null),
})

const highlightSchema = z
  .object({
    text: requiredText('highlight.text'),
    value: requiredText('highlight.value'),
    art: z.enum(HIGHLIGHT_ARTS, {
      error: `highlight.art must be one of ${HIGHLIGHT_ARTS.join(', ')}`,
    }),
    sticker: requiredText('highlight.sticker').nullable().default(null),
  })
  .refine(
    ({ art, sticker }) => art !== 'sticker' || sticker !== null,
    'highlight.sticker is required by the sticker art',
  )

const newsSchema = z.object({
  date: z.iso.date({ error: 'news.date must be a day such as 2026-12-24' }),
  title: requiredText('news.title'),
  text: requiredText('news.text'),
})

const PAIR_ERROR = 'needs two texts, before and after'

const pairSchema = (field: string) => {
  return z
    .tuple([requiredText(`${field} before`), requiredText(`${field} after`)], {
      error: `${field} ${PAIR_ERROR}`,
    })
    .transform(([before, after]) => ({ before, after }))
}

/** `- [Textos de apoio, '1,9:1', Legível]` */
const changeSchema = z
  .tuple(
    [
      requiredText('product.changes item'),
      requiredText('product.changes before'),
      requiredText('product.changes after'),
    ],
    { error: 'product.changes needs three texts per row' },
  )
  .transform(([item, before, after]) => ({ item, before, after }))

/** `- [Mede, 'o contraste de cada texto.']` */
const stepSchema = z
  .tuple([requiredText('product.does verb'), requiredText('product.does text')], {
    error: 'product.does needs a verb and a text per row',
  })
  .transform(([verb, text]) => ({ verb, text }))

const productSchema = z
  .object({
    order: z.int({ error: 'product.order must be a whole number' }).positive(),
    title: requiredText('product.title'),
    line: requiredText('product.line'),
    use: requiredText('product.use'),
    free: z.boolean({ error: 'product.free must be true or false' }),
    example: requiredText('product.example'),
    labels: pairSchema('product.labels'),
    captions: pairSchema('product.captions'),
    result: requiredText('product.result'),
    badge: z
      .enum(['new', 'updated'], { error: 'product.badge must be new or updated' })
      .nullable()
      .default(null),
    changes: z.array(changeSchema).min(1, 'product.changes needs at least one row'),
    asks: z.array(requiredText('product.asks')).min(1, 'product.asks needs at least one text'),
    does: z.array(stepSchema).min(1, 'product.does needs at least one row'),
  })
  .transform(({ free, ...product }) => ({ ...product, isFree: free }))

export const pageFrontmatterSchema = z.object({
  headline: requiredText('headline'),
  summary: requiredText('summary'),
  tagline: requiredText('tagline')
    .max(MAX_TAGLINE_LENGTH, `tagline must have at most ${MAX_TAGLINE_LENGTH} characters`)
    .nullable()
    .default(null),
  category: requiredText('category').nullable().default(null),
  icon: z
    .enum(SKILL_ICONS, { error: `icon must be one of ${SKILL_ICONS.join(', ')}` })
    .nullable()
    .default(null),
  featured: z.boolean({ error: 'featured must be true or false' }).default(false),
  audit: auditSchema.nullable().default(null),
  highlight: highlightSchema.nullable().default(null),
  news: newsSchema.nullable().default(null),
  product: productSchema.nullable().default(null),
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
