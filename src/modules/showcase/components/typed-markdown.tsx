import { TrustedHtml } from '#shared/html'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { useTypewriter } from '../hooks/use-typewriter'

type TypedMarkdownProps = {
  html: string
  text: string
}

/**
 * Types the Markdown source, then swaps in the rendered result. Both share one grid cell,
 * so the final height is reserved from the start and nothing below jumps. The column may be
 * narrower than its content, so a long line of code scrolls in its block.
 */
export const TypedMarkdown = ({ html, text }: TypedMarkdownProps) => {
  const { ref, visibleText, isDone, canReplay, replay } = useTypewriter(text)

  return (
    <div
      ref={ref}
      className="relative grid grid-cols-1"
    >
      <TrustedHtml
        html={html}
        className={`markdown col-start-1 row-start-1 ${isDone ? '' : 'invisible'}`}
      />

      {!isDone && (
        <p
          aria-hidden="true"
          className="col-start-1 row-start-1 font-mono text-label whitespace-pre-wrap text-text"
        >
          {visibleText}

          <span className="ml-0.5 inline-block h-4 w-2 translate-y-0.5 animate-caret bg-mint" />
        </p>
      )}

      {isDone && canReplay && (
        <button
          type="button"
          onClick={replay}
          className="mt-6 inline-flex w-fit press items-center gap-2 rounded-button border border-border-strong px-3 py-1.5 text-note text-text-muted hover:text-text"
        >
          <Icon
            name="replay"
            className="size-3.5"
          />

          {t('showcase.replay')}
        </button>
      )}
    </div>
  )
}
