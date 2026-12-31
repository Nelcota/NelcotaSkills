import type { TranslationKey } from '#shared/i18n'

export type PaperRow = {
  label: string
  value: string
}

export type PaperLine = {
  what: string
  period: string
  amount: string
}

export type PaperClause = {
  title: string
  /** The part of the clause in bold, before the rest. */
  strong: string | null
  text: string | null
  /** What the company still has to write. */
  gap: TranslationKey | null
}

/** A receipt or a contract, ready to show in the page or to write in a file. */
export type Paper = {
  title: string
  id: string | null
  company: string
  person: { label: string; lines: string[] }
  refund: { title: string; text: string } | null
  lines: PaperLine[]
  total: PaperRow | null
  facts: PaperRow[]
  clauses: PaperClause[]
  acceptance: string | null
  note: string | null
}
