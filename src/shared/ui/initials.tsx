type InitialsProps = {
  /** The person's name, or the e-mail of who has none yet. */
  name: string
  className?: string
}

/** The first letters of the first and the last name; of a single word, its first two. */
const lettersOf = (name: string) => {
  const words = name.trim().split(/\s+/)
  const [first = ''] = words
  const last = words.length > 1 ? words.at(-1) : undefined
  const letters = last === undefined ? first.slice(0, 2) : first.charAt(0) + last.charAt(0)

  return letters.toLocaleUpperCase('pt-BR')
}

/** The letters of a name in a circle, in the place of a picture. */
export const Initials = ({ name, className = 'size-9 bg-raised text-note' }: InitialsProps) => {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-pill font-semibold text-text ${className}`}
    >
      {lettersOf(name)}
    </span>
  )
}
