import type { TranslationKey } from '#shared/i18n'

type LegalTarget = '/ajuda' | '/assinatura' | '/privacidade' | '/reembolso' | '/termos'

type LegalPath = '/privacidade' | '/reembolso' | '/termos'

/** What goes inside a sentence: a link, a gap the company still has to fill, a word in bold. */
export type LegalPart =
  | { kind: 'link'; label: TranslationKey; to: LegalTarget }
  | { kind: 'define'; what: TranslationKey }
  | { kind: 'strong'; label: TranslationKey }

/** One sentence of the catalog, with what goes in each of its {names}. */
export type LegalText = {
  text: TranslationKey
  parts?: Readonly<Record<string, LegalPart>>
}

export type LegalTable = {
  kind: 'table'
  heads: readonly TranslationKey[]
  /** The first text of a row names it. */
  rows: readonly (readonly [LegalText, ...LegalText[]])[]
  /** On a phone the columns lose their heads: this names the last one inside its cells. */
  lastLabel?: TranslationKey
}

export type LegalBox = {
  kind: 'box'
  title: TranslationKey
  hint: TranslationKey
  action: TranslationKey
  to: LegalTarget
}

export type LegalBlock =
  | ({ kind: 'paragraph' } & LegalText)
  | { kind: 'list'; items: readonly LegalText[] }
  | LegalTable
  | LegalBox
  /** The seven days of the refund, drawn. */
  | { kind: 'days' }

export type LegalSection = {
  /** The address of the section in its page. */
  id: string
  title: TranslationKey
  summary: TranslationKey
  blocks: readonly LegalBlock[]
}

export type LegalDocument = {
  path: LegalPath
  title: TranslationKey
  lead: TranslationKey
  /** Such as 2026-12-28. Change it with the text. */
  updatedOn: string
  sections: readonly LegalSection[]
}
