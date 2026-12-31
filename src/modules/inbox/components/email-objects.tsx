import type { ReactNode } from 'react'

import { t } from '#shared/i18n'

import { formatCode } from '../inbox.service'

const HALF = 3

type EmailCodeProps = {
  code: string
}

/** The code in six places, in two halves. It is text, so it can be selected and copied. */
export const EmailCode = ({ code }: EmailCodeProps) => {
  return (
    <p className="mt-6 flex justify-center gap-1.5 md:gap-2">
      <span className="sr-only">{formatCode(code)}</span>

      {Array.from(code, (digit, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={`grid h-15 w-11 place-items-center rounded-check bg-cream font-mono text-task font-medium md:h-17 md:w-14 ${index === HALF ? 'ml-2.5 md:ml-4' : ''}`}
        >
          {digit}
        </span>
      ))}
    </p>
  )
}

const MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })

type EmailDayProps = {
  /** As YYYY-MM-DD. */
  day: string
  /** What happens on it. */
  children: ReactNode
}

/** A leaf of the desk calendar with the day that matters, and what it is beside it. */
export const EmailDay = ({ day, children }: EmailDayProps) => {
  return (
    <div className="flex items-center gap-5 md:gap-7">
      <p className="grid w-26 shrink-0 overflow-hidden rounded-box border border-paper-edge text-center md:w-30">
        <span className="bg-avatar-orange py-1.5 text-note font-semibold text-avatar-dark first-letter:uppercase">
          {MONTH.format(new Date(day))}
        </span>

        <span className="py-2.5 text-page leading-none tabular-nums md:py-3.5">
          {Number(day.slice(-2))}
        </span>
      </p>

      <div className="min-w-0">{children}</div>
    </div>
  )
}

type EmailCommandProps = {
  children: string
}

/** The command as it looks where it is pasted. */
export const EmailCommand = ({ children }: EmailCommandProps) => {
  return (
    <div className="mt-6 rounded-box bg-panel p-5 text-light">
      <p
        aria-hidden="true"
        className="flex gap-2 *:size-2.5 *:rounded-pill *:bg-selected"
      >
        <i />
        <i />
        <i />
      </p>

      <p className="mt-4 flex gap-3 font-mono wrap-anywhere">
        <span
          aria-hidden="true"
          className="text-avatar-orange select-none before:content-['>']"
        />

        {children}
      </p>
    </div>
  )
}

type EmailBubbleProps = {
  children: string
}

/** What the person wrote, as a message of theirs. */
export const EmailBubble = ({ children }: EmailBubbleProps) => {
  return (
    <div className="mt-6">
      <p className="mb-2 text-right text-note text-paper-muted">{t('inbox.youWrote')}</p>

      <p className="ml-auto w-fit max-w-[90%] rounded-box rounded-br-check bg-cream px-5 py-4 wrap-anywhere whitespace-pre-line">
        {children}
      </p>
    </div>
  )
}
