import type { RefObject } from 'react'

import { WORKS_WITH } from '#modules/skill'

const SLATS = [0, 1, 2, 3, 4] as const

type SwappingLogoProps = {
  ref: RefObject<HTMLSpanElement | null>
  /** Which assistant is in, and which one is leaving. */
  now: number
  before: number | null
}

const stateOf = (index: number, { now, before }: Omit<SwappingLogoProps, 'ref'>) => {
  if (index === now) return 'in'

  return index === before ? 'out' : 'away'
}

/** The mark of an assistant between the two words. It changes in five slats, the cut of our own. */
export const SwappingLogo = ({ ref, now, before }: SwappingLogoProps) => {
  return (
    <span
      ref={ref}
      className="swapping-logo"
    >
      {WORKS_WITH.map(({ name, logo }, index) => (
        <span
          key={name}
          data-state={stateOf(index, { now, before })}
        >
          {SLATS.map((slat) => (
            <img
              key={slat}
              src={logo}
              alt=""
              width={96}
              height={96}
              style={{
                '--slat': slat,
                '--way': slat % 2 === 0 ? -1 : 1,
                '--from': `${slat * 40 - 0.6}%`,
                '--to': `${(slat + 1) * 40 + 0.6}%`,
              }}
            />
          ))}
        </span>
      ))}
    </span>
  )
}
