import { randomInt } from 'node:crypto'

import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { emailOTP, twoFactor } from 'better-auth/plugins'

import { readConfig } from '#server/config'
import { authTables, openDatabase } from '#server/database'
import { LINK_MINUTES } from '#server/mail'
import { t } from '#shared/i18n'

import { openSessionPlugin } from './open-session.ts'

const DAY_SECONDS = 24 * 60 * 60
const RECOVERY_CODES = 8
const HALF = 4

/** No 0, 1, i, l or o: these codes are copied by hand. */
const LETTERS = '23456789abcdefghjkmnpqrstuvwxyz'

const newLetters = () => {
  return Array.from({ length: HALF }, () => LETTERS.charAt(randomInt(LETTERS.length))).join('')
}

const newRecoveryCodes = () => {
  return Array.from({ length: RECOVERY_CODES }, () => `${newLetters()}-${newLetters()}`)
}

const createAuth = (database: ReturnType<typeof openDatabase>) => {
  const { AUTH_SECRET, SITE_URL } = readConfig()

  return betterAuth({
    appName: t('app.name'),
    baseURL: SITE_URL,
    secret: AUTH_SECRET,
    database: drizzleAdapter(database, { provider: 'pg', schema: authTables }),
    emailAndPassword: { enabled: true, requireEmailVerification: true, autoSignIn: false },
    session: { expiresIn: 30 * DAY_SECONDS, updateAge: DAY_SECONDS },
    // The limits of the site are in src/server/limits: these would only see calls by address.
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    plugins: [
      emailOTP({
        expiresIn: LINK_MINUTES * 60,
        allowedAttempts: 5,
        storeOTP: 'hashed',
        // The code goes in the site's own message, beside the link.
        sendVerificationOTP: () => Promise.resolve(),
      }),
      twoFactor({
        issuer: t('app.name'),
        backupCodeOptions: { customBackupCodesGenerate: newRecoveryCodes },
      }),
      openSessionPlugin(),
    ],
  })
}

type Auth = ReturnType<typeof createAuth>

let kept: { database: ReturnType<typeof openDatabase>; auth: Auth } | null = null

/** Made when somebody first needs it, so building the pages asks for no secret. */
export const getAuth = (): Auth => {
  const database = openDatabase()

  if (kept?.database !== database) kept = { database, auth: createAuth(database) }

  return kept.auth
}
