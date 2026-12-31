import { z } from '#contract'
import { readConfig } from '#server/config'
import { collectToken, startRequest } from '#server/devices'
import { takeTurn } from '#server/limits'

import { answerJson } from './answers.ts'

const computerSchema = z.object({
  // Shown to the person before they let the computer in, so it has to draw something.
  name: z
    .string()
    .trim()
    .regex(/[^\s\p{C}]/u)
    .max(80),
  system: z.string().trim().min(1).max(40),
  kind: z.enum(['laptop', 'desktop']),
  assistants: z.array(z.enum(['claude', 'codex', 'gemini', 'cursor', 'copilot'])).max(5),
})

const waitSchema = z.object({ secret: z.string().min(1).max(200) })

/** Nobody is signed in yet, so the limit is for all the computers together. */
const REQUESTS = { max: 300, minutes: 10 } as const

const readBody = async (request: Request): Promise<unknown> => {
  return request.json().catch(() => null)
}

/** The command ran on a computer: gives it a code, and the page where the person says yes. */
export const startConnection = async (request: Request) => {
  const computer = computerSchema.safeParse(await readBody(request))

  if (!computer.success) return answerJson({ error: 'bad-request' }, 400)

  if (!(await takeTurn('connect', REQUESTS))) return answerJson({ error: 'too-many' }, 429)

  const { secret, code } = await startRequest(computer.data)
  const page = `${readConfig().SITE_URL}/conectar?codigo=${code}`

  return answerJson({ secret, code, page })
}

/** Asked again and again by the computer, until the person answers on the page. */
export const waitForConnection = async (request: Request) => {
  const asked = waitSchema.safeParse(await readBody(request))

  if (!asked.success) return answerJson({ error: 'bad-request' }, 400)

  return answerJson(await collectToken(asked.data.secret))
}
