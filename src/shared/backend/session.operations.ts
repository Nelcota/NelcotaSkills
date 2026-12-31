import { createServerFn } from '@tanstack/react-start'

import { z } from '#contract'
import { findSignedIn } from '#server/auth'
import { runWaitingDays, settleOpenPix } from '#server/billing'
import { moveClock, readToday } from '#server/clock'
import { sendMessage } from '#server/help'
import { done } from '#server/http'
import { listLocalMails } from '#server/mail'
import { readSession } from '#server/session'
import { asVisitor } from '#server/visits'

import { daysSchema, messageSchema } from './backend.schema'

/** Who is signed in, or null, with the charges of the day already taken care of. */
export const loadSession = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() =>
    asVisitor('loadSession', async (visit) => {
      const person = await findSignedIn(visit)

      if (person === null) return done(null)

      await runWaitingDays()
      await settleOpenPix(person)

      return done(await readSession(person))
    }),
  )

/** Open to everybody. Who is signed in has the message kept with their account. */
export const sendHelpMessage = createServerFn({ method: 'POST' })
  .validator(messageSchema)
  .handler(({ data }) =>
    asVisitor('sendHelpMessage', async (visit) => {
      const person = await findSignedIn(visit)

      return sendMessage({ ...data, owner: person?.user ?? null })
    }),
  )

/** The inbox and the calendar of a developer's computer. Empty on the real site. */
export const loadLocalInbox = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() =>
    asVisitor('loadLocalInbox', async () => {
      return done({ mails: await listLocalMails(), today: await readToday() })
    }),
  )

export const moveLocalClock = createServerFn({ method: 'POST' })
  .validator(daysSchema)
  .handler(({ data }) =>
    asVisitor('moveLocalClock', async () => {
      await moveClock(data.days)
      await runWaitingDays()

      return done(null)
    }),
  )
