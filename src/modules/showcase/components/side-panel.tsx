import { TrustedHtml } from '#shared/html'

import type { SideView } from '../showcase.types'
import { AnswerCard } from './answer-card'
import { TypedMarkdown } from './typed-markdown'

type SidePanelProps = {
  side: SideView
  isAfter: boolean
}

const SideContent = ({ side, isAfter }: SidePanelProps) => {
  if (side.kind !== 'markdown') return null

  if (isAfter && side.text !== null) {
    return (
      <TypedMarkdown
        html={side.html}
        text={side.text}
      />
    )
  }

  return (
    <TrustedHtml
      html={side.html}
      className="markdown"
    />
  )
}

/** One answer as text. The one with the skill types itself in. */
export const SidePanel = ({ side, isAfter }: SidePanelProps) => {
  return (
    <AnswerCard isAfter={isAfter}>
      <div className="grow rounded-field bg-bg p-4 sm:p-5">
        <SideContent
          side={side}
          isAfter={isAfter}
        />
      </div>
    </AnswerCard>
  )
}
