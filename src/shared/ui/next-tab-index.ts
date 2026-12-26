const TAB_STEPS: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
}

/** Where the arrow, Home and End keys move the focus in a row of tabs, or null for other keys. */
export const nextTabIndex = (current: number, key: string, count: number): number | null => {
  if (count <= 0) return null

  if (key === 'Home') return 0

  if (key === 'End') return count - 1

  const step = TAB_STEPS[key]

  if (step === undefined) return null

  return (current + step + count) % count
}
