import { readDocument, skillParamsSchema, z } from '#contract'

// What the server accepts. A call that does not fit is refused before anything runs.

const MAX_PHOTO = 400_000

const emailSchema = z.email().max(254)
const passwordSchema = z.string().min(8).max(128)
/** A password that already exists: only its size is checked, so old ones keep working. */
const typedPasswordSchema = z.string().min(1).max(128)
const tokenSchema = z.string().min(1).max(200)
/** Spaces and characters that draw nothing are not a name. */
const wordsSchema = z
  .string()
  .trim()
  .regex(/[^\s\p{C}]/u)
const planSchema = z.enum(['monthly', 'yearly'])
const cardSchema = z.object({
  number: z.string().min(12).max(30),
  expiry: z.string().max(7),
  securityCode: z.string().max(4),
})

export const signInSchema = z.object({
  email: emailSchema,
  password: typedPasswordSchema,
  code: z.string().max(12).optional(),
})

export const confirmationSchema = z.object({
  email: emailSchema,
  code: z.string().length(6),
  password: passwordSchema,
})

export const phoneCodeSchema = z.object({ code: z.string().length(6) })

export const addressSchema = z.object({ email: emailSchema })

export const linkRequestSchema = z.object({
  email: emailSchema,
  purpose: z.enum(['new-password', 'sign-in']),
})

const secondCodeSchema = z.string().max(12).optional()

export const linkSchema = z.object({ token: tokenSchema, code: secondCodeSchema })

export const newPasswordSchema = z.object({
  token: tokenSchema,
  password: passwordSchema,
  code: secondCodeSchema,
})

export const newEmailSchema = z.object({ email: emailSchema, password: typedPasswordSchema })

export const identitySchema = z.object({ password: typedPasswordSchema })

export const deletionSchema = z.object({ password: typedPasswordSchema.nullable() })

export const nameSchema = z.object({ name: wordsSchema.max(120) })

export const photoSchema = z.object({
  photo: z.string().startsWith('data:image/webp;base64,').max(MAX_PHOTO).nullable(),
})

export const settingsSchema = z.object({
  theme: z.enum(['dark', 'light', 'system']).exactOptional(),
  hasNewsByEmail: z.boolean().exactOptional(),
  hasChargeReminder: z.boolean().exactOptional(),
  hasAutoUpdate: z.boolean().exactOptional(),
  avatarColor: z.enum(['graphite', 'green', 'orange', 'sand', 'steel']).exactOptional(),
  isCalm: z.boolean().exactOptional(),
})

export const idSchema = z.object({ id: z.uuid() })

/** The ids of sessions are made by the library, in its own shape. */
export const accessSchema = z.object({ id: z.string().min(1).max(64) })

export const couponSchema = z.object({ code: z.string().min(1).max(40), plan: planSchema })

export const orderSchema = z.object({
  plan: planSchema,
  name: wordsSchema.max(120),
  document: z
    .string()
    .max(18)
    .refine((text) => readDocument(text) === 'valid'),
  couponCode: z.string().max(40).nullable(),
})

export const cardOrderSchema = z.object({ order: orderSchema, card: cardSchema })

export const newCardSchema = z.object({ card: cardSchema })

export const planChoiceSchema = z.object({ plan: planSchema })

export const requestCodeSchema = z.object({ code: z.string().min(1).max(20) })

export const openedSchema = z.object({
  skills: z.array(skillParamsSchema.shape.name).max(100),
})

export const favoriteSchema = z.object({
  skill: skillParamsSchema.shape.name,
  isFavorite: z.boolean(),
})

export const messageSchema = z.object({
  topic: z.enum(['billing', 'access', 'skill', 'refund', 'other']),
  message: wordsSchema.max(5000),
  email: emailSchema,
})

export const daysSchema = z.object({ days: z.number().int().min(1).max(400) })
