import type { TranslationKey } from '#shared/i18n'

/** One thing the company keeps about the person, and what they can do about it. */
export type KeptItem = {
  id: 'access' | 'card' | 'devices' | 'document' | 'email' | 'name' | 'photo'
  label: string
  value: string
  why: TranslationKey
  /** Until when it is kept. Null while the company still has to define the period. */
  until: TranslationKey | null
  action: TranslationKey
  to: '/ajuda' | '/assinatura' | '/assinatura/email' | '/configuracoes'
}
