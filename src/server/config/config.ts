import { z } from '#contract'

const LOCAL_HOSTS = new Set(['127.0.0.1', '[::1]', 'localhost'])

const configSchema = z
  .object({
    DATABASE_URL: z.url(),
    /** Signs the cookies and locks what is kept encrypted. A new one signs everybody out. */
    AUTH_SECRET: z.string().min(32),
    SITE_URL: z.url(),
    /** On a developer's computer: messages stay here, no money moves and the calendar can be moved. */
    IS_LOCAL: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
  })
  .refine(
    ({ IS_LOCAL, SITE_URL }) => !IS_LOCAL || LOCAL_HOSTS.has(new URL(SITE_URL).hostname),
    {
      // Whoever opens a local site reads every message and signs in with an example account.
      error: 'IS_LOCAL is only for a site opened on this computer.',
    },
  )

type Config = z.output<typeof configSchema>

/** Read when something first needs it, so building the pages asks for nothing. */
export const readConfig = (): Config => configSchema.parse(process.env)
