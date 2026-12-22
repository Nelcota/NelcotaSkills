// What the rules may ask of TypeScript, the same for the native API (TypeScript 7) and the classic one (5 and 6).

// A syntax node of either API. The rules read its fields by name (expression, type, parent), which both share.
export type AstNode = { readonly kind: number }

export const KIND_NAMES = [
  'AnyKeyword',
  'ArrayLiteralExpression',
  'ArrowFunction',
  'AsExpression',
  'AwaitExpression',
  'BinaryExpression',
  'Block',
  'CallExpression',
  'CaseClause',
  'ConditionalExpression',
  'DefaultClause',
  'FunctionDeclaration',
  'FunctionExpression',
  'Identifier',
  'MethodDeclaration',
  'NonNullExpression',
  'ObjectLiteralExpression',
  'Parameter',
  'ParenthesizedExpression',
  'PropertyAccessExpression',
  'PropertyAssignment',
  'PropertyDeclaration',
  'ReturnStatement',
  'SatisfiesExpression',
  'SwitchStatement',
  'TypeAssertionExpression',
  'TypeReference',
  'VariableDeclaration',
] as const

export type KindName = (typeof KIND_NAMES)[number]

export type Kinds = Record<KindName, number>

// A literal a switch can match: "s:open", "n:2", "b:true", "null", "undefined".
export type LiteralKey = string

export type TypeInfo = {
  text: string
  isAny: boolean
  // any itself, or a Promise of any.
  carriesAny: boolean
  isUnknown: boolean
  // unknown itself, or a Promise of unknown.
  carriesUnknown: boolean
  isError: boolean
  // The type is a type parameter, or one sits in its union or type arguments: `T`, `T | null`, `Promise<T>`.
  hasTypeParameter: boolean
  // null or undefined is one of its values.
  hasNullish: boolean
  // Every value it can hold, when it is a finite set of literals; else null.
  literals: LiteralKey[] | null
}

export type SourceUnit<N extends AstNode> = {
  // Absolute path, with forward slashes.
  path: string
  root: N
  text: string
}

export type Diagnostic = { file: string | null; code: number }

// N is the node type of the API in use. The rules never see it: they get nodes from the engine and hand them back.
export type Engine<N extends AstNode> = {
  version: string
  api: 'native' | 'classic'
  kinds: Kinds
  options: Record<string, unknown>
  sources: SourceUnit<N>[]
  children: (node: N) => N[]
  // A child node by field name (expression, type, name, initializer, parent), or null.
  field: (node: N, name: string) => N | null
  // A list of child nodes by field name (arguments, parameters, typeArguments, clauses), or [].
  items: (node: N, name: string) => N[]
  // Offsets in the file's text: the first character of the node, comments excluded, and the end.
  start: (node: N) => number
  end: (node: N) => number
  typeOf: (node: N) => TypeInfo | null
  contextualTypeOf: (node: N) => TypeInfo | null
  // Whether a value of the first node's type fits the second node's type; null when either is unknown to the checker.
  isAssignable: (from: N, to: N | 'context') => boolean | null
  // A key for the symbol a name refers to, through imports: the same key at the declaration and at every call.
  symbolKey: (node: N) => string | null
  errors: () => Diagnostic[]
  close: () => void
}

// Code that works on any engine: it is handed the one that was opened, whatever its node type.
export type EngineUser<T> = <N extends AstNode>(engine: Engine<N>) => T | Promise<T>
