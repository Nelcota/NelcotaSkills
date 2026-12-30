import { useState } from 'react'

import { t } from '#shared/i18n'
import { Icon, PasteWindow, useOnline, type PastePlace } from '#shared/ui'

import { splitAtSkill } from '../free.service'

type InstallTextProps = {
  text: string
  place: PastePlace
  onCopied: () => void
}

type AlertProps = {
  title: string
  children: string
}

const Alert = ({ title, children }: AlertProps) => {
  return (
    <div
      role="alert"
      className="mt-4 flex gap-3 text-info"
    >
      <Icon
        name="warning"
        className="mt-0.5 size-5 shrink-0"
      />

      <div>
        <p className="font-semibold text-text">{title}</p>

        <p className="text-note text-muted">{children}</p>
      </div>
    </div>
  )
}

/** What is in the way of copying or installing. */
const Help = ({ isRefused }: { isRefused: boolean }) => {
  const isOnline = useOnline()

  if (isRefused) return <Alert title={t('free.refusedTitle')}>{t('free.refusedText')}</Alert>

  if (!isOnline) return <Alert title={t('free.offlineTitle')}>{t('free.offlineText')}</Alert>

  return null
}

/** The text that installs the skill, drawn as the place where it is pasted. */
export const InstallText = ({ text, place, onCopied }: InstallTextProps) => {
  const [isRefused, setIsRefused] = useState(false)

  const { start, option, end } = splitAtSkill(text)

  const finish = (isWritten: boolean) => {
    setIsRefused(!isWritten)

    if (isWritten) onCopied()
  }

  return (
    <>
      <PasteWindow
        place={place}
        text={text}
        label={t(place === 'chat' ? 'paste.copyMessage' : 'paste.copyCommand')}
        isMain
        onCopy={finish}
      >
        {start}

        <span className="whitespace-nowrap">{option}</span>

        {end}
      </PasteWindow>

      <Help isRefused={isRefused} />
    </>
  )
}
