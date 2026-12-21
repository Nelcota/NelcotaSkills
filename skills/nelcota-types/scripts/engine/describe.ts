// One TypeInfo from either API's type object: both expose the same TypeFlags names, read through these accessors.

import type { LiteralKey, TypeInfo } from './engine.types.ts'

export type TypeAccess<T> = {
  flags: Record<string, unknown>
  flagsOf: (type: T) => number
  valueOf: (type: T) => unknown
  intrinsicNameOf: (type: T) => string | null
  // The members of a union, or null when it is not one.
  members: (type: T) => readonly T[] | null
  typeArguments: (type: T) => readonly T[]
  text: (type: T) => string
}

const flag = (flags: Record<string, unknown>, name: string) => {
  const value = flags[name]

  return typeof value === 'number' ? value : 0
}

const has = <T>(access: TypeAccess<T>, type: T, name: string) => (access.flagsOf(type) & flag(access.flags, name)) !== 0

// Each literal flag, and how its value becomes a key. Booleans carry their value in the intrinsic name.
const LITERAL_READERS: [flag: string, read: (value: unknown, name: string | null) => LiteralKey | null][] = [
  ['StringLiteral', (value) => (typeof value === 'string' ? `s:${value}` : null)],
  ['NumberLiteral', (value) => (typeof value === 'number' ? `n:${String(value)}` : null)],
  ['BooleanLiteral', (_value, name) => `b:${name ?? ''}`],
  ['Null', () => 'null'],
  ['Undefined', () => 'undefined'],
]

const literalKey = <T>(access: TypeAccess<T>, type: T): LiteralKey | null => {
  const reader = LITERAL_READERS.find(([name]) => has(access, type, name))

  return reader === undefined ? null : reader[1](access.valueOf(type), access.intrinsicNameOf(type))
}

const literalsOf = <T>(access: TypeAccess<T>, type: T) => {
  const members = access.members(type) ?? [type]
  const keys = members.map((member) => literalKey(access, member))

  if (keys.some((key) => key === null)) return null


  // The two APIs list union members in different orders; sorted, reports read the same.
  return keys.flatMap((key) => key ?? []).sort()
}

const isTypeParameter = <T>(access: TypeAccess<T>, type: T) => has(access, type, 'TypeParameter')

const mentionsTypeParameter = <T>(access: TypeAccess<T>, type: T) => {
  const members = access.members(type) ?? [type]
  const nested = members.flatMap((member) => [member, ...access.typeArguments(member)])

  return nested.some((member) => isTypeParameter(access, member))
}

// A Promise of any is any one await later: what `fetch(...).then((r) => r.json())` gives.
const PROMISE = /^(?:Promise|PromiseLike)</

const isAnyType = <T>(access: TypeAccess<T>, type: T) => has(access, type, 'Any') && access.intrinsicNameOf(type) !== 'error'

const isPromiseOf = <T>(access: TypeAccess<T>, type: T, match: (argument: T) => boolean) =>
  PROMISE.test(access.text(type)) && access.typeArguments(type).some(match)

export const describeType = <T>(access: TypeAccess<T>, type: T): TypeInfo => {
  const isError = access.intrinsicNameOf(type) === 'error'
  const members = access.members(type) ?? [type]
  const isAny = isAnyType(access, type)
  const isUnknown = has(access, type, 'Unknown')

  return {
    text: access.text(type),
    isAny,
    carriesAny: isAny || isPromiseOf(access, type, (argument) => isAnyType(access, argument)),
    isUnknown,
    carriesUnknown: isUnknown || isPromiseOf(access, type, (argument) => has(access, argument, 'Unknown')),
    isError,
    hasTypeParameter: mentionsTypeParameter(access, type),
    hasNullish: members.some((member) => has(access, member, 'Null') || has(access, member, 'Undefined')),
    literals: literalsOf(access, type),
  }
}
