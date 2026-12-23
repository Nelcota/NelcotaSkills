// How a line of any language is cut into pieces that can be compared.

export type Token = { kind: 'string' | 'regex' | 'number' | 'word' | 'mark'; text: string }

const TOKEN =
  /(?<string>'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\\n]|\\.)*`)|(?<regex>(?<=[(=,:?&|!{[]\s*)\/(?:[^/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*)|(?<number>\d+(?:[.,_]\d+)*)|(?<word>[\p{L}_$][\p{L}\p{N}_$]*)|(?<mark>[=!<>]=+|=>|&&|\|\||\?\?|\S)/gu

const KINDS = ['string', 'regex', 'number', 'word'] as const

const TEMPLATE_PART = /\$\{((?:[^{}]|\{[^{}]*\})*)\}|((?:(?!\$\{)[\s\S])+)/g

// `#${order.id}` is a text and an expression.
const templateTokens = (template: string): Token[] =>
  [...template.slice(1, -1).matchAll(TEMPLATE_PART)].flatMap((part): Token[] => {
    if (part[1] !== undefined) return tokensOf(part[1])

    return [{ kind: 'string', text: `'${part[0]}'` }]
  })

export const tokensOf = (line: string): Token[] =>
  [...line.matchAll(TOKEN)].flatMap((match): Token[] => {
    const kind = KINDS.find((name) => match.groups?.[name] !== undefined) ?? 'mark'

    if (match[0].length > 1 && match[0].startsWith('`')) return templateTokens(match[0])

    return [{ kind, text: match[0] }]
  })

// What a quoted text or a pattern holds, without its delimiters and flags.
export const insideOf = (token: Token) => {
  if (token.kind === 'string') return token.text.slice(1, -1)

  if (token.kind === 'regex') return token.text.slice(1, token.text.lastIndexOf('/'))

  return token.text
}

// Work done once for each line, however many changes ask about it.
export const oncePer = <Key extends object, Value>(work: (key: Key) => Value) => {
  const known = new WeakMap<Key, { value: Value }>()

  return (key: Key): Value => {
    const found = known.get(key)

    if (found !== undefined) return found.value

    const value = work(key)

    known.set(key, { value })

    return value
  }
}

export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()

// createdAt, created_at and CREATED-AT all give ['created', 'at'].
export const partsOf = (name: string) =>
  plain(name.replaceAll(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2'))
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

export const escapeForRegExp = (text: string) => text.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`)

// The text as a whole word: v2 is not found inside v20 or rev2.
export const wholeWord = (text: string, flags = 'u') =>
  new RegExp(String.raw`(?<![\p{L}\p{N}_$])${escapeForRegExp(text)}(?![\p{L}\p{N}_$])`, flags)

const COMMENT_OR_IMPORT = /^\s*(?:\/\/|\/?\*|#(?!\w+\s*=)|import\b|from\b|use\b|using\b|require\b)/

export const isCode = (line: string) => line.trim() !== '' && !COMMENT_OR_IMPORT.test(line)
