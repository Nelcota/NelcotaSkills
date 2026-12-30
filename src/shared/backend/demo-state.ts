import { z } from '#contract'
import type { Session } from '#contract'

const STORAGE_KEY = 'nelcota-demo'

const daySchema = z.iso.date()
const planSchema = z.enum(['monthly', 'yearly'])
const methodSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('pix') }),
  z.object({ kind: z.literal('card'), lastDigits: z.string() }),
])

const sessionSchema = z.object({
  account: z.object({
    email: z.string(),
    name: z.string().nullable(),
    document: z.string().nullable(),
    hasPassword: z.boolean(),
    hasGoogle: z.boolean().optional(),
    hasTwoSteps: z.boolean().optional(),
    photo: z.string().nullable().optional(),
  }),
  subscription: z
    .object({
      status: z.enum(['active', 'past-due', 'canceled', 'ended']),
      plan: planSchema,
      price: z.number(),
      startedOn: daySchema,
      nextChargeOn: daySchema,
      usableUntil: daySchema,
      refundUntil: daySchema.nullable(),
      graceUntil: daySchema.nullable(),
      method: methodSchema,
      nextPlan: planSchema.nullable(),
    })
    .nullable(),
  receipts: z.array(
    z.object({
      id: z.string(),
      paidOn: daySchema,
      plan: planSchema,
      total: z.number(),
      discount: z.object({ code: z.string(), amount: z.number() }).nullable(),
      method: methodSchema,
      refundedOn: daySchema.nullable(),
      periodEndsOn: daySchema,
      nextChargeOn: daySchema.nullable(),
    }),
  ),
  devices: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      system: z.string(),
      kind: z.enum(['laptop', 'desktop']),
      isConnected: z.boolean(),
      isInUse: z.boolean(),
      assistants: z.array(z.enum(['claude', 'codex', 'gemini', 'cursor', 'copilot'])),
    }),
  ),
  openedSkills: z.array(z.string()).optional(),
  favoriteSkills: z.array(z.string()).optional(),
  settings: z
    .object({
      theme: z.enum(['dark', 'light', 'system']).exactOptional(),
      hasNewsByEmail: z.boolean().exactOptional(),
      hasChargeReminder: z.boolean().exactOptional(),
      hasAutoUpdate: z.boolean().exactOptional(),
      avatarColor: z.enum(['graphite', 'green', 'orange', 'sand', 'steel']).exactOptional(),
      isCalm: z.boolean().exactOptional(),
    })
    .optional(),
  accesses: z
    .array(
      z.object({
        id: z.string(),
        place: z.string(),
        browser: z.enum(['chrome', 'edge', 'firefox', 'safari']).nullable(),
        system: z.enum(['android', 'apple', 'windows']).nullable(),
        isPhone: z.boolean(),
        lastSeenOn: daySchema,
        isCurrent: z.boolean(),
      }),
    )
    .optional(),
}) satisfies z.ZodType<Session>

const mailSchema = z.object({
  id: z.string(),
  kind: z.enum([
    'confirm-account',
    'sign-in-link',
    'new-password-link',
    'new-email-link',
    'email-changed',
    'receipt',
    'renewal-notice',
    'payment-failed',
    'subscription-ended',
    'subscription-canceled',
    'refund',
    'help-received',
    'connect-command',
    'account-deleted',
    'security-change',
    'skill-news',
  ]),
  to: z.string(),
  sentOn: daySchema,
  /** The token of the link, or the code to type. */
  secret: z.string().nullable(),
  /** What the message quotes, such as the number of a receipt. */
  reference: z.string().nullable(),
  /** What was asked, in the copy of a message to the help page. */
  ticket: z
    .object({
      topic: z.enum(['billing', 'access', 'skill', 'refund', 'other']),
      message: z.string(),
      answerBy: daySchema,
    })
    .nullable()
    .default(null),
  /** What changed in the way the account is protected. */
  change: z
    .enum(['google-on', 'google-off', 'two-steps-on', 'two-steps-off', 'new-codes'])
    .nullable()
    .default(null),
  /** The news of a skill, as it was written the day it was sent. */
  news: z
    .object({ name: z.string(), skill: z.string(), title: z.string(), text: z.string() })
    .nullable()
    .default(null),
})

const demoStateSchema = z.object({
  session: sessionSchema.nullable(),
  /** The accounts of this browser by e-mail, with what each had when it signed out. */
  accounts: z.record(
    z.string(),
    z.object({ password: z.string().nullable(), session: sessionSchema }),
  ),
  /** Who signed up and did not type the code yet. */
  pending: z.object({ email: z.string(), password: z.string() }).nullable(),
  mails: z.array(mailSchema),
})

export type DemoMail = z.infer<typeof mailSchema>

export type DemoState = z.infer<typeof demoStateSchema>

const EMPTY: DemoState = { session: null, accounts: {}, pending: null, mails: [] }

const parse = (text: string | null): DemoState => {
  if (text === null) return EMPTY

  try {
    const parsed = demoStateSchema.safeParse(JSON.parse(text))

    return parsed.success ? parsed.data : EMPTY
  } catch {
    return EMPTY
  }
}

const load = () => {
  if (typeof window === 'undefined') return EMPTY

  try {
    return parse(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return EMPTY
  }
}

/** A private window may refuse storage: the demo then lasts until the page reloads. */
const save = (state: DemoState) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))

    return true
  } catch {
    return false
  }
}

/** Holds the demo's data in the browser, and tells the screens when it changes. */
export const createDemoStore = () => {
  const listeners = new Set<() => void>()
  let state = load()

  const notify = () => {
    for (const listener of listeners) listener()
  }

  return {
    read: () => state,
    update: (change: (current: DemoState) => DemoState) => {
      state = change(state)

      save(state)
      notify()
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)

      const onStorage = (event: StorageEvent) => {
        if (event.key !== STORAGE_KEY) return

        state = parse(event.newValue)
        notify()
      }

      window.addEventListener('storage', onStorage)

      return () => {
        listeners.delete(listener)
        window.removeEventListener('storage', onStorage)
      }
    },
  }
}

export type DemoStore = ReturnType<typeof createDemoStore>
