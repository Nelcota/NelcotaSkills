const WHERE_LINES = 6

const readCode = (error: Error) => {
  const code: unknown = 'code' in error ? error.code : undefined

  return typeof code === 'string' ? code : ''
}

/**
 * What went wrong and where, without what the person sent: a failed query carries its values in
 * the message, and an e-mail or a CPF has no place in a log.
 */
export const describeError = (error: unknown): string => {
  if (!(error instanceof Error)) return 'something that is not an error was thrown'

  const cause = error.cause instanceof Error ? error.cause : error
  const lines = (error.stack ?? '').split('\n').map((line) => line.trim())
  const where = lines.filter((line) => /^at |@.*:\d+/.test(line)).slice(0, WHERE_LINES)

  return [`${error.name} ${cause.name} ${readCode(cause)}`.trim(), ...where].join('\n  ')
}
