// Copied from kit/result.ts by `bun run sync:kit`: edit the original, then run it again.

// Expected failures travel as values; throw is kept for the unexpected.

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export const ok = <T>(value: T): Result<T> => ({ ok: true, value })

export const fail = <T>(error: string): Result<T> => ({ ok: false, error })

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

export const firstLine = (error: unknown) => (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? ''

// Every result succeeded: their values in order. Else the first error.
export const allOk = <T>(results: Result<T>[]): Result<T[]> => {
  const values: T[] = []

  for (const result of results) {
    if (!result.ok) return fail(result.error)

    values.push(result.value)
  }

  return ok(values)
}

type Values<T extends Record<string, Result<unknown>>> = { [K in keyof T]: T[K] extends Result<infer V> ? V : never }

// Every key of results was copied from a successful result of the matching type.
const hasEveryField = <T extends Record<string, Result<unknown>>>(values: Record<string, unknown>, results: T): values is Values<T> =>
  Object.keys(results).every((key) => Object.hasOwn(values, key))

// The same for named results: one object of values, or the first error in key order.
export const allFields = <T extends Record<string, Result<unknown>>>(results: T): Result<Values<T>> => {
  const values: Record<string, unknown> = {}

  for (const [key, result] of Object.entries(results)) {
    if (!result.ok) return fail(result.error)

    values[key] = result.value
  }

  if (!hasEveryField(values, results)) return fail('a field was lost while reading the results')

  return ok(values)
}
