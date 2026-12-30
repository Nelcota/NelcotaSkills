import type { Period } from '#shared/calendar'

export type MethodFilter = 'all' | 'card' | 'pix'

/** The filters as the address keeps them, so Back and a reload find the same list. */
export type ReceiptSearch = {
  de?: string | undefined
  ate?: string | undefined
  forma?: 'cartao' | 'pix' | undefined
}

/** A period chosen by its name instead of its days. */
export type PeriodShortcut = {
  name: string
  period: Period
}
