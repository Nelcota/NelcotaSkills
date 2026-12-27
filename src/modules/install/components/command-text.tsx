import { Fragment } from 'react'

import { t } from '#shared/i18n'

import { commandWords } from '../install.service'

type CommandTextProps = {
  command: string
}

/** The words of a terminal line, each kept whole, with the skill's name in its own color. */
export const CommandText = ({ command }: CommandTextProps) => {
  const words = commandWords(command)

  return (
    <>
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
    </>
  )
}
