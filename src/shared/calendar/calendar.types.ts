/** From one day to another, both included, as YYYY-MM-DD. */
export type Period = {
  from: string
  to: string
}

export type MarkedDays = {
  /** Something happened on them. */
  done: ReadonlySet<string>
  /** Something will. */
  next: string | null
}
