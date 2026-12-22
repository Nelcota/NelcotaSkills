// The compiler flags that make types tell the truth, and which of them a project leaves off.

const STRICT_FAMILY = new Set(['noImplicitAny', 'strictNullChecks', 'strictFunctionTypes', 'strictBindCallApply', 'strictPropertyInitialization', 'useUnknownInCatchVariables', 'alwaysStrict'])

export type StrictFlag = { name: string; catches: string }

export const STRICT_FLAGS: StrictFlag[] = [
  { name: 'strictNullChecks', catches: 'null and undefined reaching code that does not expect them' },
  { name: 'noImplicitAny', catches: 'values with no type that silently become any' },
  { name: 'useUnknownInCatchVariables', catches: 'catch (error) used as an Error without checking' },
  { name: 'noUncheckedIndexedAccess', catches: 'array[i] and record[key] read as present when they can be missing' },
  { name: 'exactOptionalPropertyTypes', catches: '`{ name: undefined }` passed where name may only be absent' },
  { name: 'noImplicitOverride', catches: 'a method that silently stops overriding after a rename in the base class' },
  { name: 'noFallthroughCasesInSwitch', catches: 'a case that runs into the next one by accident' },
  { name: 'noImplicitReturns', catches: 'a path through a function that returns nothing' },
]

const STRICT_BY_DEFAULT = 6

// From TypeScript 6 on, a tsconfig that says nothing about strict has it on.
export const withDefaults = (options: Record<string, unknown>, version: string): Record<string, unknown> =>
  options['strict'] === undefined && Number.parseInt(version, 10) >= STRICT_BY_DEFAULT ? { ...options, strict: true } : options

export const isOn = (options: Record<string, unknown>, name: string) => {
  const value = options[name]

  if (value === true) return true

  if (value === false) return false


  return STRICT_FAMILY.has(name) && options['strict'] === true
}

export const missingFlags = (options: Record<string, unknown>) => STRICT_FLAGS.filter((flag) => !isOn(options, flag.name)).map((flag) => flag.name)

// strict-off: the two flags without which almost every type can hold null, undefined or any.
export const looseCore = (options: Record<string, unknown>) => ['strictNullChecks', 'noImplicitAny'].filter((name) => !isOn(options, name))
