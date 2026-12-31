import type { Theme } from '#shared/backend'

type PageProps = {
  tone: 'day' | 'night'
}

const TONES = { day: 'sample-day', night: 'sample-night' } as const

const TILES = [0, 1, 2]

/** Black in both themes, with the mark in white. */
const Rail = () => {
  return (
    <>
      <path
        className="fill-night-back"
        d="M0 0h16v96H0z"
      />

      <circle
        className="fill-night-ink"
        cx="8"
        cy="11"
        r="3.5"
      />
    </>
  )
}

/** This same page, small: the agents, the menu and the blocks. */
const Page = ({ tone }: PageProps) => {
  return (
    <svg
      viewBox="0 0 160 96"
      className={`col-start-1 row-start-1 w-full ${TONES[tone]}`}
    >
      <path
        className="fill-(--sample-back)"
        d="M0 0h160v96H0z"
      />
      <Rail />
      <path
        className="fill-(--sample-soft)"
        d="M22 9h15v3H22zM22 22h12v3H22zM22 31h15v3H22zM22 40h10v3H22z"
      />
      <rect
        className="fill-(--sample-page)"
        x="44"
        y="5"
        width="111"
        height="86"
        rx="7"
      />
      <path
        className="fill-(--sample-ink)"
        d="M54 17h44v6H54z"
      />

      {TILES.map((index) => (
        <rect
          key={index}
          className="fill-(--sample-tile)"
          x={54 + index * 32}
          y="34"
          width="28"
          height="26"
          rx="4"
        />
      ))}

      <path
        className="fill-(--sample-soft)"
        d="M54 70h38v3H54zM54 78h26v3H54z"
      />
    </svg>
  )
}

type ThemeSampleProps = {
  theme: Theme
}

/** What each theme looks like. The automatic one shows both, split along the cut of the mark. */
export const ThemeSample = ({ theme }: ThemeSampleProps) => {
  return (
    <span
      aria-hidden="true"
      className="grid overflow-hidden rounded-row"
    >
      {theme !== 'dark' && <Page tone="day" />}

      {theme !== 'light' && (
        <span
          className={`col-start-1 row-start-1 grid ${theme === 'system' ? 'sample-half' : ''}`}
        >
          <Page tone="night" />
        </span>
      )}
    </span>
  )
}
