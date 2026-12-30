import type { AssistantName } from '#shared/backend'
import { ASSISTANTS } from '#shared/ui'

/** What the person runs on the computer to connect. */
export const CONNECT_COMMAND = 'npx nelcota conectar'

/** Here Copilot goes by its full name, as this is where the person looks for theirs. */
export const CONNECTABLE = {
  ...ASSISTANTS,
  copilot: { ...ASSISTANTS.copilot, name: 'GitHub Copilot' },
} as const

const list = new Intl.ListFormat('pt-BR', { type: 'conjunction' })

/** "Claude e Cursor". */
export const joinNames = (assistants: readonly AssistantName[]) => {
  return list.format(assistants.map((assistant) => CONNECTABLE[assistant].name))
}
