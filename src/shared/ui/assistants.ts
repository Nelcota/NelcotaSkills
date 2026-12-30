import type { AssistantName, Device } from '#shared/backend'

type Assistant = {
  name: string
  /** An SVG in public/brands. */
  logo: string
}

/** The short name and the logo of each assistant a computer may have. */
export const ASSISTANTS = {
  claude: { name: 'Claude', logo: '/brands/claude.svg' },
  codex: { name: 'Codex', logo: '/brands/codex.svg' },
  gemini: { name: 'Gemini', logo: '/brands/gemini.svg' },
  cursor: { name: 'Cursor', logo: '/brands/cursor.svg' },
  copilot: { name: 'Copilot', logo: '/brands/github-copilot.svg' },
} as const satisfies Record<AssistantName, Assistant>

/** The assistants of the connected computers, each once. */
export const connectedAssistants = (devices: readonly Device[]) => {
  const names = devices
    .filter(({ isConnected }) => isConnected)
    .flatMap((device) => device.assistants)

  return [...new Set(names)].map((name) => ASSISTANTS[name])
}
