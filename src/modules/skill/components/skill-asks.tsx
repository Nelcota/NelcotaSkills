import { useState } from 'react'

import { t } from '#shared/i18n'
import { Icon, useCopy } from '#shared/ui'

type SkillAsksProps = {
  asks: readonly string[]
}

/** Requests that call the skill, ready to paste in the assistant. */
export const SkillAsks = ({ asks }: SkillAsksProps) => {
  const { isCopied, copy } = useCopy()
  const [lastAsk, setLastAsk] = useState<string | null>(null)

  const [isRefused, setIsRefused] = useState(false)

  const copyAsk = async (ask: string) => {
    setLastAsk(ask)
    setIsRefused(!(await copy(ask)))
  }

  return (
    <section>
      <h2 className="text-heading">{t('skill.asks')}</h2>

      <ul className="mt-4 text-lead">
        {asks.map((ask) => (
          <li key={ask}>
            <button
              type="button"
              aria-label={t('skill.copyAsk', { text: ask })}
              onClick={() => void copyAsk(ask)}
              className="group flex min-h-15 w-full items-center justify-between gap-4 py-2.5 text-left"
            >
              <span className="text-balance">{ask}</span>

              <span
                className={`grid size-11 shrink-0 place-items-center rounded-pill transition-colors ${isCopied && lastAsk === ask ? 'bg-accent text-on-accent' : 'bg-lift group-hover:bg-lift-chosen'}`}
              >
                <Icon
                  name={isCopied && lastAsk === ask ? 'check' : 'copy'}
                  className="size-5"
                />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <output className="block min-h-5.5 text-note text-info">
        {isCopied && t('skill.askCopied')}

        {isRefused && t('skill.askRefused')}
      </output>
    </section>
  )
}
