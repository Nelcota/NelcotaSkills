import { useState } from 'react'

/** The currency sign stays still: only what comes after it lines up by the right and rolls. */
const splitAmount = (text: string) => {
  const start = Math.max(0, text.search(/\d/))

  return { sign: text.slice(0, start), digits: text.slice(start) }
}

type RollingTextProps = {
  /** An amount, already formatted. */
  text: string
}

/** An amount whose changed digits roll into the new ones. The others stay still. */
export const RollingText = ({ text }: RollingTextProps) => {
  const [{ from, to }, setChange] = useState({ from: text, to: text })

  if (to !== text) setChange({ from: to, to: text })

  const { sign, digits } = splitAmount(to)
  const old = splitAmount(from).digits
  const length = Math.max(old.length, digits.length)
  const before = old.padStart(length)
  const after = digits.padStart(length)

  return (
    <>
      <span className="sr-only">{text}</span>

      <span
        aria-hidden="true"
        className="inline-flex whitespace-pre"
      >
        {sign}

        {Array.from(after, (character, index) => {
          const previous = before[index] ?? ''

          if (character === ' ') return null

          if (character === previous) return <span key={index}>{character}</span>

          const delay = `${String((length - index) * 28)}ms`

          return (
            <span
              key={`${to}-${String(index)}`}
              className="rolling-digit"
            >
              <i style={{ animationDelay: delay }}>{previous.trim()}</i>

              <b style={{ animationDelay: delay }}>{character}</b>
            </span>
          )
        })}
      </span>
    </>
  )
}
