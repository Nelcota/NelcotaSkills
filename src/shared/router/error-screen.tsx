import type { ReactNode } from 'react'

type ErrorScreenProps = {
  id: string
  code: string
  title: string
  hint: string
  children: ReactNode
}

/** The frame shared by the error pages: the status code at full size, a title and the ways out. */
export const ErrorScreen = ({ id, code, title, hint, children }: ErrorScreenProps) => {
  const titleId = `${id}-title`

  return (
    <section
      className="flex min-h-[calc(100dvh-4rem)] flex-col items-center justify-center px-gutter py-15 text-center"
      aria-labelledby={titleId}
    >
      <p className="animate-rise text-code text-text">{code}</p>

      <h1
        id={titleId}
        className="mt-10 max-w-3xl animate-rise text-heading text-balance text-text [animation-delay:30ms]"
      >
        {title}
      </h1>

      <p className="mt-4 max-w-lg animate-rise text-body text-text-soft [animation-delay:60ms]">
        {hint}
      </p>

      <div className="mt-9 flex animate-rise flex-wrap items-center justify-center gap-4 [animation-delay:90ms]">
        {children}
      </div>
    </section>
  )
}
