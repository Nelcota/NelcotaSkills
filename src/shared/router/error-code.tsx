import { Logo } from '#shared/ui'

/** What the mark stands for: the first zero, or the O of a word. */
const ROUND = /[0O]/

type ErrorCodeProps = {
  /** Such as "404", or a word such as "OFFLINE". */
  code: string
  /** Something is being waited for, so the mark breathes. */
  isWaiting?: boolean
}

/** The code of a failure, very large, with the mark in the place of its zero or its O. */
export const ErrorCode = ({ code, isWaiting = false }: ErrorCodeProps) => {
  const round = code.search(ROUND)
  const size = /\d/.test(code) ? 'text-giant' : 'text-giant-word'

  return (
    <p
      aria-hidden="true"
      className={`flex items-center justify-center gap-[0.06em] tabular-nums select-none ${size}`}
    >
      {code.slice(0, round)}
      <Logo className={`size-[0.72em] shrink-0 ${isWaiting ? 'breathing' : ''}`} />
      {code.slice(round + 1)}
    </p>
  )
}
