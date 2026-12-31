import { getRequestHeaders, setResponseHeader } from '@tanstack/react-start/server'

import type { Outcome } from '#contract'
import { findSignedIn, type SignedIn, type Visit } from '#server/auth'
import { describeError, failed } from '#server/http'

/**
 * Runs the work of one call. An expected failure is an answer; anything else is written down,
 * without what the person sent, and the screen only hears that it did not work.
 */
export const asVisitor = async <Value, Failure extends string = never>(
  name: string,
  work: (visit: Visit) => Promise<Outcome<Value, Failure>>,
): Promise<Outcome<Value, Failure>> => {
  const visit: Visit = { headers: new Headers(getRequestHeaders()), cookies: [] }

  try {
    const outcome = await work(visit)

    if (outcome.ok && visit.cookies.length > 0) setResponseHeader('set-cookie', visit.cookies)

    return outcome
  } catch (error) {
    console.error(`server call failed: ${name}\n  ${describeError(error)}`)

    return failed('unavailable')
  }
}

/** The same, for what only who is signed in can do. */
export const asPerson = async <Value, Failure extends string = never>(
  name: string,
  work: (person: SignedIn, visit: Visit) => Promise<Outcome<Value, Failure>>,
): Promise<Outcome<Value, Failure | 'signed-out'>> => {
  return asVisitor<Value, Failure | 'signed-out'>(name, async (visit) => {
    const person = await findSignedIn(visit)

    return person === null ? failed('signed-out') : work(person, visit)
  })
}
