import type { TranslationKey } from '#shared/i18n'

import type { LegalBlock, LegalPart, LegalText } from './legal.types'

/** Short ways to write the pages: see terms.service.ts, privacy.service.ts and refund.service.ts. */

export const paragraph = (
  text: TranslationKey,
  parts: LegalText['parts'] = {},
): LegalBlock => ({
  kind: 'paragraph',
  text,
  parts,
})

export const define = (what: TranslationKey): LegalPart => ({ kind: 'define', what })

export const strong = (label: TranslationKey): LegalPart => ({ kind: 'strong', label })

export const LINKS = {
  help: { kind: 'link', label: 'legal.help', to: '/ajuda' },
  subscription: { kind: 'link', label: 'legal.subscription', to: '/assinatura' },
  terms: { kind: 'link', label: 'legal.terms', to: '/termos' },
  privacy: { kind: 'link', label: 'legal.privacy', to: '/privacidade' },
  refund: { kind: 'link', label: 'legal.refund', to: '/reembolso' },
} as const satisfies Record<string, LegalPart>

/** How to reach the company, the same sentence in the terms and in the refund page. */
export const CONTACT = paragraph('legal.contact', {
  help: LINKS.help,
  email: define('legal.defineSupportEmail'),
})

/**
 * The section being read: the last one that touches the band at the top of the window. Above all of
 * them it is the first, and at the end of the page the last, even when it is too short to get there.
 */
export const findCurrentSection = (
  ids: readonly string[],
  { visible, isAtEnd }: { visible: ReadonlySet<string>; isAtEnd: boolean },
) => {
  if (isAtEnd) return ids.at(-1) ?? null

  return ids.findLast((id) => visible.has(id)) ?? ids[0] ?? null
}
