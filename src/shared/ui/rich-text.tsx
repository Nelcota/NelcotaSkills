import { createElement, Fragment, type ReactNode } from 'react'

import { t, type TranslationKey } from '#shared/i18n'

/** Never typed in a message, so it can mark where each part goes. */
const EDGE = '\u0000'

type RichTextProps = {
  message: TranslationKey
  /** What goes in each {name} of the message: a link, a word in bold, a mark. */
  parts: Readonly<Record<string, ReactNode>>
}

/** A sentence of the catalog with elements in it, kept whole there instead of cut in pieces. */
export const RichText = ({ message, parts }: RichTextProps) => {
  const slots = Object.fromEntries(
    Object.keys(parts).map((name) => [name, `${EDGE}${name}${EDGE}`]),
  )
  const pieces = t(message, slots).split(EDGE)

  // Text and names take turns. Spread as children, they need no keys.
  return createElement(
    Fragment,
    null,
    ...pieces.map((piece, index) => (index % 2 === 0 ? piece : parts[piece])),
  )
}
