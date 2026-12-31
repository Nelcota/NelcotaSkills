import { eq } from 'drizzle-orm'

import { authTables, openDatabase } from '#server/database'
import { clearLimit, isOverLimit, takeTurn } from '#server/limits'

import { getAuth } from './auth.ts'
import { TRIES } from './password.ts'
import { findSignedIn, openSession, type Visit, withCookies } from './visit.ts'

type Person = { id: string; twoFactorEnabled: boolean }

/** Six digits come from the phone; anything else is one of the codes kept for when it is lost. */
const isPhoneCode = (code: string) => /^\d{6}$/.test(code)

const isRightCode = async (headers: Headers, code: string) => {
  const { api } = getAuth()
  const verify = isPhoneCode(code) ? api.verifyTOTP : api.verifyBackupCode

  try {
    await verify({ body: { code: code.toLowerCase() }, headers })

    return true
  } catch {
    return false
  }
}

/** Opens a session that the browser only gets to know about if the code is right. */
const openWithCode = async (visit: Visit, userId: string, code: string) => {
  const hidden: Visit = { headers: visit.headers, cookies: [] }

  await openSession(hidden, userId)

  const headers = withCookies(visit, hidden.cookies)

  if (await isRightCode(headers, code)) {
    visit.cookies.push(...hidden.cookies)

    return true
  }

  const opened = await findSignedIn({ headers })

  if (opened !== null) {
    const { session } = authTables

    await openDatabase().delete(session).where(eq(session.id, opened.session.id))
  }

  return false
}

/**
 * Lets in who already proved who they are, by the password or by a link. Every door comes through
 * here, so the second step is asked for in all of them. Answers null once the account is open.
 */
export const openAccount = async (visit: Visit, person: Person, code: string | undefined) => {
  const key = `second-step:${person.id}`

  if (!person.twoFactorEnabled) {
    await openSession(visit, person.id)

    return null
  }

  if (code === undefined) return 'needs-code'

  // Counted before it is looked at, so that many codes at the same moment get no more tries.
  if (!(await takeTurn(key, TRIES))) return 'too-many'

  if (await openWithCode(visit, person.id, code)) {
    await clearLimit(key)

    return null
  }

  return (await isOverLimit(key, TRIES.max)) ? 'too-many' : 'wrong-code'
}
