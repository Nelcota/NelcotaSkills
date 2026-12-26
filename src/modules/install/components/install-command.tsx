import { Fragment } from 'react'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { useCopy } from '../hooks/use-copy'
import { commandWords } from '../install.service'

type InstallCommandProps = {
  command: string
}

/** The terminal line that installs a skill, with a button that copies it. */
export const InstallCommand = ({ command }: InstallCommandProps) => {
  const { isCopied, copy } = useCopy()

  const words = commandWords(command)
  const label = t(isCopied ? 'install.copied' : 'install.copy')

  return (
    <div className="flex w-full min-w-0 items-start gap-3 rounded-field border border-border-strong bg-bg py-2 pr-2 pl-4 text-left">
      <code className="min-w-0 grow py-1.5 font-mono text-note leading-6 wrap-break-word text-text">
        <span
          aria-hidden="true"
          className="text-mint select-none"
        >
          {t('install.shellPrompt')}
        </span>

        {words.map(({ key, word }, position) => (
          <Fragment key={key}>
            {position > 0 && ' '}

            {/* The last word is the skill, the one part that changes. */}
            <span
              className={`inline-block max-w-full wrap-anywhere ${position === words.length - 1 ? 'text-pink' : ''}`}
            >
              {word}
            </span>
          </Fragment>
        ))}
      </code>

      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={() => void copy(command)}
        className="flex size-9 shrink-0 press items-center justify-center rounded-row text-text-muted hover:bg-tint hover:text-text"
      >
        <Icon
          key={isCopied ? 'done' : 'copy'}
          name={isCopied ? 'done' : 'copy'}
          className={isCopied ? 'size-4.5 animate-pop text-mint' : 'size-4.5'}
        />
      </button>

      <span
        aria-live="polite"
        className="sr-only"
      >
        {isCopied && t('install.copied')}
      </span>
    </div>
  )
}
