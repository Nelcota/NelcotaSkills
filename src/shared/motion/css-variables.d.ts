import 'react'

declare module 'react' {
  /** The custom properties the pieces with motion read in the style sheet. */
  interface CSSProperties {
    [name: `--${string}`]: number | string | undefined
  }
}
