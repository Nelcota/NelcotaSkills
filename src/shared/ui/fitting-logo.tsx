import { Logo } from './logo'

type FittingLogoProps = {
  /** Which half is already in its place: the first, then the second. */
  fitted: readonly [boolean, boolean]
  className?: string
}

/** The mark in two halves. Both slide into place when something is complete. */
export const FittingLogo = ({ fitted, className = '' }: FittingLogoProps) => {
  const [isFirstIn, isSecondIn] = fitted

  return (
    <div
      data-first={isFirstIn}
      data-second={isSecondIn}
      className={`fitting-logo ${className}`}
    >
      <Logo className="size-full overflow-visible" />
    </div>
  )
}
