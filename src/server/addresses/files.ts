import { readPhoto } from '#server/account'
import { findSignedIn } from '#server/auth'
import { readLocalMail } from '#server/mail'

import { answerNothing } from './answers.ts'

/** The photo of who is asking. For anybody else it does not exist. */
export const answerPhoto = async ({ headers }: Request, id: string) => {
  const person = await findSignedIn({ headers })
  const bytes = person === null ? null : await readPhoto(person, id)

  if (bytes === null) return answerNothing()

  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

/** A message this computer kept, as a mail reader would get it. It runs no script. */
export const answerLocalMail = async (id: string) => {
  const html = await readLocalMail(id)

  if (html === null) return answerNothing()

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy':
        "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'",
      'X-Frame-Options': 'SAMEORIGIN',
      'Cache-Control': 'no-store',
    },
  })
}
