import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { RichText, ToDefine } from '#shared/ui'

import type { LegalPart, LegalText } from '../legal.types'

const renderPart = (part: LegalPart) => {
  if (part.kind === 'define') return <ToDefine what={part.what} />

  if (part.kind === 'strong') {
    return <b className="font-semibold text-text">{t(part.label)}</b>
  }

  return (
    <Link
      to={part.to}
      className="text-text text-link"
    >
      {t(part.label)}
    </Link>
  )
}

type LegalSentenceProps = {
  sentence: LegalText
}

/** One sentence, with its links and gaps in place. */
export const LegalSentence = ({ sentence }: LegalSentenceProps) => {
  const parts = Object.entries(sentence.parts ?? {}).map(
    ([name, part]) => [name, renderPart(part)] as const,
  )

  return (
    <RichText
      message={sentence.text}
      parts={Object.fromEntries(parts)}
    />
  )
}
