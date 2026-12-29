// How a use ends. "look" is for what only the person who knows the page can judge.

export type Use = { name: string; state: 'pass' | 'fail' | 'look' | 'skipped'; detail: string }

export type Verdict = Pick<Use, 'state' | 'detail'>

const QUOTE_LIMIT = 60

export const quoted = (text: string) => `"${text.length > QUOTE_LIMIT ? `${text.slice(0, QUOTE_LIMIT)}…` : text}"`

export const pass = (detail = ''): Verdict => ({ state: 'pass', detail })

export const miss = (detail: string): Verdict => ({ state: 'fail', detail })

export const look = (detail: string): Verdict => ({ state: 'look', detail })

export const skip = (detail: string): Verdict => ({ state: 'skipped', detail })
