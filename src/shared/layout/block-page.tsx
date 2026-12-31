import type { ReactNode } from 'react'

import { Blades, Logo } from '#shared/ui'

import { PlainHeader } from './plain-header'

type BlockPageProps = {
  children: ReactNode
  /** The steps of the purchase, or a link, at the end of the header. */
  aside?: ReactNode
  /** Small print or links at the foot of the page. */
  footer?: ReactNode
  /** 480px for a form or an error, 600px for a task. */
  size?: 'form' | 'task'
  /** Where the brand leads. */
  home?: '/' | '/minhas-skills'
  /** Everything typed so far is right: one wave of light goes across the page. */
  isReady?: boolean
}

const SIZES = { form: 'max-w-form', task: 'max-w-task' } as const

/** One framed block in the middle of the page, under the mark: sign up, sign in, connect. */
export const BlockPage = ({
  children,
  aside,
  footer,
  size = 'form',
  home = '/',
  isReady = false,
}: BlockPageProps) => {
  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <Blades pulse={isReady} />

      <PlainHeader to={home}>{aside}</PlainHeader>

      <main
        id="content"
        className="page flex flex-1 flex-col items-center gap-5.5 pt-7 pb-8 lg:gap-7 lg:pt-11 lg:pb-10"
      >
        <Logo className="my-2 size-16 lg:my-3 lg:size-20" />

        <div className={`w-full panel px-5 py-7 lg:p-9 ${SIZES[size]}`}>{children}</div>
      </main>

      {footer !== undefined && (
        <footer className="page pb-8 text-center text-note text-muted">{footer}</footer>
      )}
    </div>
  )
}
