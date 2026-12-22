// Every rule: how serious it is and how to fix it. The cause of each finding is written where it is measured.

export type Level = 'issue' | 'warn'

export const RULES = {
  'unchecked-any': 'issue',
  'double-cast': 'issue',
  'narrowing-cast': 'issue',
  'generic-cast': 'issue',
  'non-exhaustive': 'issue',
  'ts-ignore': 'issue',
  'strict-off': 'issue',
  'default-swallows': 'warn',
  'non-null': 'warn',
  'explicit-any': 'warn',
  'any-inferred': 'warn',
  'bare-expect-error': 'warn',
} as const satisfies Record<string, Level>

export type RuleName = keyof typeof RULES

// The schema libraries the fix can use when the project already depends on one, in the order they are tried.
const VALIDATORS = [
  { name: 'zod', call: 'Schema.parse(value)' },
  { name: 'valibot', call: 'v.parse(Schema, value)' },
  { name: 'arktype', call: 'Schema.assert(value)' },
  { name: 'typebox', call: 'Value.Parse(Schema, value)' },
  { name: '@sinclair/typebox', call: 'Value.Parse(Schema, value)' },
  { name: 'effect', call: 'Schema.decodeUnknownSync(Schema)(value)' },
  { name: 'yup', call: 'schema.validateSync(value)' },
  { name: 'superstruct', call: 'create(value, Struct)' },
] as const

export const validatorOf = (dependencies: string[]) => VALIDATORS.find((validator) => dependencies.includes(validator.name)) ?? null

const checkAdvice = (dependencies: string[]) => {
  const validator = validatorOf(dependencies)

  if (validator === null) return 'a type guard (`(value: unknown): value is T`) that checks the fields the code reads; ask before adding a schema library'


  return `\`${validator.call}\` with ${validator.name}, already a dependency, and take the type from the schema`
}

const FIXES: Record<RuleName, (dependencies: string[]) => string> = {
  'unchecked-any': (dependencies) => `Check the value where it enters, once: ${checkAdvice(dependencies)}.`,
  'double-cast': () => 'Remove the `as unknown`: when the direct cast is refused, the two types do not fit. Fix the type where the value is made, or check the value.',
  'narrowing-cast': () => 'Narrow instead of claiming: `instanceof`, `in`, a check on the discriminant or a type guard. In a DOM listener, `event.currentTarget` already has the element type.',
  'generic-cast': (dependencies) => `Let the caller pass what checks the value and infer the type from it (\`load(url, Schema)\`), so no call picks the type with <…>. The check: ${checkAdvice(dependencies)}.`,
  'non-exhaustive': () => 'Handle every member, then end with `default: { const unhandled: never = value; throw new Error(`unhandled: ${String(unhandled)}`) }`: a member added later then fails the build here.',
  'ts-ignore': () => 'Fix the error it hides. If it must stay, write `// @ts-expect-error <why>`, which fails once the error is gone.',
  'strict-off': () => 'Fix the other findings, then measure `strictNullChecks` and `noImplicitAny` with the `flags` command. At +0 errors, turn them on; above 0, give the user the numbers.',
  'default-swallows': () => 'Name every member in its own case and keep `default` only for the `never` check, so a new member is a build error instead of the default branch.',
  'non-null': () => 'Handle the missing case (an early return, a default value, an error with a message), or fix the type upstream when the value truly cannot be missing.',
  'explicit-any': () => 'Write the real type, or `unknown` and narrow it where it is read.',
  'any-inferred': (dependencies) => `Give the value a checked type where it enters: ${checkAdvice(dependencies)}.`,
  'bare-expect-error': () => 'Say why on the same line: `// @ts-expect-error <reason>`.',
}

export const fixOf = (rule: RuleName, dependencies: string[]) => FIXES[rule](dependencies)
