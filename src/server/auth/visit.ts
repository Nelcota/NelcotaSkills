import { splitSetCookieHeader } from 'better-auth/cookies'

import { getAuth } from './auth.ts'

/** One call of a browser: what it sent, and the cookies it takes back. */
export type Visit = {
  headers: Headers
  cookies: string[]
}

type Answer = { headers: Headers | null | undefined }

/** The cookies of an answer, one by one: the library may send them all in one line. */
const readCookies = ({ headers }: Answer) => {
  return (headers?.getSetCookie() ?? []).flatMap((line) => splitSetCookieHeader(line))
}

/** Hands the browser the cookies of an answer. */
export const keepCookies = (visit: Visit, answer: Answer) => {
  visit.cookies.push(...readCookies(answer))
}

/** The same call, as if the browser already had the cookies it was just given. */
export const withCookies = ({ headers }: Visit, cookies: readonly string[]) => {
  const next = new Headers(headers)
  const given = cookies.map((cookie) => cookie.split(';')[0])

  next.set('cookie', [headers.get('cookie'), ...given].filter(Boolean).join('; '))

  return next
}

/** Who is signed in, asked of the database every time: a session closed elsewhere stops at once. */
export const findSignedIn = async ({ headers }: Pick<Visit, 'headers'>) => {
  return getAuth().api.getSession({ headers })
}

export type SignedIn = NonNullable<Awaited<ReturnType<typeof findSignedIn>>>

export const openSession = async (visit: Visit, userId: string) => {
  const answer = await getAuth().api.openSession({
    body: { userId },
    headers: visit.headers,
    returnHeaders: true,
  })

  keepCookies(visit, answer)
}
