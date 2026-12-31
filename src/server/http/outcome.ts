export const done = <Value>(value: Value) => ({ ok: true, value }) as const

export const failed = <Failure extends string>(error: Failure) =>
  ({ ok: false, error }) as const
