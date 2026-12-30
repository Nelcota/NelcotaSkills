type SpinnerProps = {
  className?: string
}

/** A quiet turning ring beside the words that say what is being waited for. */
export const Spinner = ({ className = '' }: SpinnerProps) => {
  return (
    <span
      aria-hidden="true"
      className={`size-4 shrink-0 animate-spin rounded-pill border-2 border-current border-t-transparent ${className}`}
    />
  )
}
