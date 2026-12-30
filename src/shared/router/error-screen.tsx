import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { t } from '#shared/i18n'
import { Blades, Logo } from '#shared/ui'

import { ErrorCode } from './error-code'

type ErrorScreenProps = {
  id: string
  code: string
  /** What the code is called, such as "Erro 404": the way to tell it to somebody. */
  label: string
  title: string
  hint: string
  isWaiting?: boolean
  children: ReactNode
}

/** The frame of the error pages: the brand, the code, what to do and the ways out. */
export const ErrorScreen = ({
  id,
  code,
  label,
  title,
  hint,
  isWaiting = false,
  children,
}: ErrorScreenProps) => {
  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <Blades pulse={id} />

      <header className="page flex justify-center pt-8 lg:pt-10">
        <Link
          to="/"
          className="flex min-h-11 items-center gap-3 text-task"
        >
          <Logo className="size-9" />

          {t('app.name')}
        </Link>
      </header>

      <main
        id="content"
        className="page flex flex-1 flex-col items-center justify-center pt-6 pb-16 text-center"
      >
        <ErrorCode
          code={code}
          isWaiting={isWaiting}
        />

        <p className="mt-6 text-lead text-accent">{label}</p>

        <h1
          id={`${id}-title`}
          className="mt-2 text-page text-balance"
        >
          {title}
        </h1>

        <p className="mt-4 max-w-form text-lead text-balance text-info">{hint}</p>

        <div className="mt-9 flex w-full flex-wrap justify-center gap-3 max-sm:flex-col">
          {children}
        </div>
      </main>
    </div>
  )
}
