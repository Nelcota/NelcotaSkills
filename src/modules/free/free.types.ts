import type { TranslationKey } from '#shared/i18n'

/** What the page says about a free skill. */
export type FreeGuide = {
  /** The technical name of the skill, which is also the name of its scene. */
  name: 'nelcota-contrast' | 'nelcota-inkline'
  /** A request to try the skill with, once it is installed. */
  request: TranslationKey
}

export type FreeSkill = FreeGuide & {
  title: string
  /** What was measured with the skill, in one line. */
  result: string
}
