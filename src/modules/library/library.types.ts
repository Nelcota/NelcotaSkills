import type { SkillView } from '#modules/skill'

/** What the library shows of a skill. */
export type LibrarySkill = Pick<
  SkillView,
  | 'asks'
  | 'badge'
  | 'category'
  | 'does'
  | 'icon'
  | 'isFree'
  | 'labels'
  | 'name'
  | 'news'
  | 'result'
  | 'title'
  | 'use'
>

/** Why the paid skills are closed: never subscribed, over, or waiting for a payment. */
export type LockReason = 'ended' | 'never' | 'payment'

export type LibraryNews = {
  kind: 'canceled' | 'connect' | 'ended' | 'past-due'
  title: string
  text: string
  action: string
  to: '/assinar' | '/assinatura' | '/conectar'
}

/** The other ways to look at the library, as the address names them. */
export type LibraryView = 'favoritas' | 'novidades'

export type NewsKind = 'new' | 'updated'
