/** The pieces every drawing is made of: gray lines, and one part in blue that carries the idea. */

type BoxProps = {
  x: number
  y: number
  width: number
  height: number
  /** The part the skill acts on. */
  isKey?: boolean
  /** What was there before, or is still missing. */
  isGhost?: boolean
}

export const Box = ({ x, y, width, height, isKey = false, isGhost = false }: BoxProps) => {
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      rx={Math.min(6, height / 3)}
      fill={isKey ? 'var(--color-spot-tint)' : 'none'}
      stroke={isKey ? 'var(--color-spot)' : 'currentColor'}
      strokeDasharray={isGhost ? '4 4' : undefined}
    />
  )
}

type BarProps = {
  x: number
  y: number
  width: number
  isKey?: boolean
  isFaint?: boolean
}

/** A line of text, drawn as a pill. */
export const Bar = ({ x, y, width, isKey = false, isFaint = false }: BarProps) => {
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={6}
      rx={3}
      fill={isKey ? 'var(--color-spot)' : 'currentColor'}
      opacity={isFaint ? 0.35 : undefined}
      stroke="none"
    />
  )
}

type BarsProps = {
  x: number
  /** The top and the width of each line. */
  lines: readonly (readonly [y: number, width: number])[]
  isKey?: boolean
  isFaint?: boolean
}

/** Several lines of text that start together. */
export const Bars = ({ x, lines, isKey = false, isFaint = false }: BarsProps) => {
  return (
    <>
      {lines.map(([y, width]) => (
        <Bar
          key={y}
          x={x}
          y={y}
          width={width}
          isKey={isKey}
          isFaint={isFaint}
        />
      ))}
    </>
  )
}

type StrokeProps = {
  d: string
  isKey?: boolean
  isGhost?: boolean
}

export const Stroke = ({ d, isKey = false, isGhost = false }: StrokeProps) => {
  return (
    <path
      d={d}
      fill="none"
      stroke={isKey ? 'var(--color-spot)' : 'currentColor'}
      strokeDasharray={isGhost ? '4 4' : undefined}
    />
  )
}
