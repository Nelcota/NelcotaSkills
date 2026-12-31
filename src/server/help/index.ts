import { sql } from 'drizzle-orm'

import { addDays, type HelpTicket, type HelpTopic } from '#contract'
import { readToday } from '#server/clock'
import { openDatabase, tables } from '#server/database'
import { done, failed } from '#server/http'
import { takeTurn } from '#server/limits'
import { sendMail, writeHelpMail } from '#server/mail'

const ANSWER_DAYS = 5
const NUMBER_LENGTH = 4
const MESSAGES = { max: 5, minutes: 60 } as const
const ALL_MESSAGES = { max: 200, minutes: 60 } as const

type Message = {
  topic: HelpTopic
  message: string
  email: string
  /** Who is signed in, or null. */
  owner: { id: string; email: string } | null
}

/** The number only exists once the message is written down. */
export const sendMessage = async ({ topic, message, email, owner }: Message) => {
  // Each message sends a copy to an address anybody can type: all of them together have a limit too.
  const turns = await Promise.all([
    takeTurn(`help:${email.toLowerCase()}`, MESSAGES),
    takeTurn('help', ALL_MESSAGES),
  ])

  if (turns.includes(false)) return failed('unavailable')

  const today = await readToday()
  const answerBy = addDays(today, ANSWER_DAYS)
  // Not lpad: past four digits it would cut the number, and give one that already exists.
  const number = sql`to_char(nextval('ticket_number'), ${`FM${'9'.repeat(12)}${'0'.repeat(NUMBER_LENGTH)}`})`

  const [row] = await openDatabase()
    .insert(tables.helpTicket)
    .values({
      id: sql`${`${today.slice(0, 4)}-`} || ${number}`,
      topic,
      message,
      email,
      userId: owner?.id ?? null,
      answerBy,
    })
    .returning({ id: tables.helpTicket.id })

  if (row === undefined) return failed('unavailable')

  const ticket: HelpTicket = { id: row.id, topic, email, answerBy }

  // Anybody can type an address that is not theirs: only the owner reads the message back.
  const isOwn = owner?.email === email.toLowerCase()
  const mail = writeHelpMail({ ticket, message: isOwn ? message : null })

  await sendMail({ kind: 'help-received', to: email, mail })

  return done(ticket)
}
