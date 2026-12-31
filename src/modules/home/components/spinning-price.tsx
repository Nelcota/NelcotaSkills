import { useState } from 'react'

type SpinningPriceProps = {
  /** Such as "R$ 99,90". */
  value: string
}

/** The symbol of the money stays where it is: only what comes after the space changes. */
const split = (price: string) => {
  const start = price.search(/\d/)

  return { symbol: price.slice(0, start), digits: price.slice(start) }
}

/** Only the digits that change turn, from the right to the left. */
export const SpinningPrice = ({ value }: SpinningPriceProps) => {
  const [shown, setShown] = useState({ value, before: value })

  if (shown.value !== value) setShown({ value, before: shown.value })

  const { symbol, digits } = split(value)
  const old = split(shown.before).digits
  const length = Math.max(digits.length, old.length)
  const now = digits.padStart(length)
  const before = old.padStart(length)

  return (
    <p className="price-figure">
      <span className="sr-only">{value}</span>

      <span
        key={value}
        aria-hidden="true"
        className="inline-flex whitespace-pre"
      >
        <span>{symbol}</span>

        {Array.from(now, (character, index) =>
          character === ' ' || character === before[index] ? (
            <span key={index}>{character.trim()}</span>
          ) : (
            <span
              key={index}
              className="price-digit"
              style={{ '--turn': length - index }}
            >
              <i>{before[index]?.trim()}</i>
              <b>{character.trim()}</b>
            </span>
          ),
        )}
      </span>
    </p>
  )
}
