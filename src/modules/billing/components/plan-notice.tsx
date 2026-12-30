import { Icon } from '#shared/ui'

import type { PlanNews } from '../billing.types'

type PlanNoticeProps = {
  news: PlanNews
  /** It answers something the person just did, so the focus goes to it. */
  isAnswer: boolean
}

const focusOnMount = (notice: HTMLOutputElement | null) => notice?.focus()

/** The line at the top of the plan: what just changed, or what needs attention. */
export const PlanNotice = ({ news, isAnswer }: PlanNoticeProps) => {
  return (
    <output
      ref={isAnswer ? focusOnMount : undefined}
      tabIndex={-1}
      data-landing=""
      className="tile mx-gutter mb-3 flex gap-3.5 px-6 py-5 lg:mx-7"
    >
      <Icon
        name={news.isGood ? 'done' : 'warning'}
        className={`mt-0.5 size-5 shrink-0 ${news.isGood ? 'text-good' : 'text-accent'}`}
      />

      <div className="min-w-0">
        <p className="font-semibold">{news.title}</p>

        <p className="mt-0.5 wrap-anywhere text-muted">{news.text}</p>
      </div>
    </output>
  )
}
