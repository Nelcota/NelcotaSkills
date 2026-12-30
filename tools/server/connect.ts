import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { homedir, hostname, platform } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'

import { z } from '#contract'

// Stands in for `npx nelcota conectar` on a developer's computer: the same conversation with the
// site, but the skills go to a folder of their own instead of the assistants of the person.

const ASK_EVERY_MS = 2000

const ASSISTANTS = {
  claude: '.claude',
  codex: '.codex',
  gemini: '.gemini',
  cursor: '.cursor',
  copilot: '.copilot',
} as const

const SYSTEMS: Readonly<Record<string, string>> = { win32: 'Windows', darwin: 'Mac' }

const startedSchema = z.object({ secret: z.string(), code: z.string(), page: z.url() })

const waitedSchema = z.object({
  status: z.enum(['allowed', 'denied', 'expired', 'waiting']),
  token: z.string().optional(),
})

const listSchema = z.object({ skills: z.array(z.object({ name: z.string() })) })

const skillSchema = z.object({
  files: z.array(z.object({ path: z.string(), content: z.string() })),
})

const { values } = parseArgs({
  options: {
    site: { type: 'string', default: 'http://localhost:3000' },
    to: { type: 'string', default: '.local-skills' },
  },
})

const ask = async (path: string, init: RequestInit = {}): Promise<unknown> => {
  const answer = await fetch(new URL(path, values.site), init)

  if (!answer.ok) throw new Error(`${path} answered ${String(answer.status)}`)

  return answer.json()
}

const send = (path: string, body: unknown) => {
  return ask(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

const waitForAnswer = async (secret: string) => {
  for (;;) {
    const { status, token } = waitedSchema.parse(
      await send('/api/conectar/esperar', { secret }),
    )

    if (status !== 'waiting') return { status, token }

    await Bun.sleep(ASK_EVERY_MS)
  }
}

const install = async (name: string, headers: Record<string, string>) => {
  const { files } = skillSchema.parse(await ask(`/api/skills/${name}`, { headers }))

  const folder = resolve(values.to, name)

  for (const { path, content } of files) {
    const target = resolve(folder, path)

    // The site is trusted, but nothing it says may write outside this folder.
    if (!target.startsWith(folder + sep)) throw new Error(`Unexpected path: ${path}`)

    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, Buffer.from(content, 'base64'))
  }
}

const found = z.array(z.enum(['claude', 'codex', 'gemini', 'cursor', 'copilot'])).parse(
  Object.entries(ASSISTANTS).flatMap(([name, folder]) => {
    return existsSync(join(homedir(), folder)) ? [name] : []
  }),
)

const started = startedSchema.parse(
  await send('/api/conectar/pedir', {
    name: hostname(),
    system: SYSTEMS[platform()] ?? 'Linux',
    kind: 'desktop',
    assistants: found,
  }),
)

console.info(`Código: ${started.code}\nAutorize em: ${started.page}`)

const { status, token } = await waitForAnswer(started.secret)

if (token === undefined) {
  console.info(status === 'denied' ? 'Você não autorizou este computador.' : 'O código venceu.')
  process.exit(1)
}

const headers = { Authorization: `Bearer ${token}` }
const { skills } = listSchema.parse(await ask('/api/skills', { headers }))

for (const { name } of skills) await install(name, headers)

console.info(`Pronto: ${String(skills.length)} skills em ${resolve(values.to)}`)
