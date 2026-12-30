import { Bar, Bars, Box, Stroke } from './pieces'

/** A very long name that used to run over the edge, now inside its card. */
export const BoltDrawing = () => {
  return (
    <>
      <Box
        x={28}
        y={52}
        width={96}
        height={60}
        isKey
      />

      <circle
        cx={46}
        cy={70}
        r={8}
        fill="none"
        stroke="var(--color-spot)"
      />

      <Bars
        x={62}
        lines={[
          [62, 50],
          [76, 42],
          [90, 48],
        ]}
        isKey
      />

      <Stroke
        d="M124 65h56"
        isGhost
      />

      <Box
        x={134}
        y={80}
        width={38}
        height={32}
      />

      <Bar
        x={28}
        y={124}
        width={110}
      />
    </>
  )
}

const ROWS = [50, 62, 104, 116, 128] as const

/** Thousands of rows, and only the ones in view being drawn. */
export const ListDrawing = () => {
  return (
    <>
      {ROWS.map((y) => (
        <Bar
          key={y}
          x={32}
          y={y}
          width={120}
          isFaint
        />
      ))}

      <Box
        x={22}
        y={72}
        width={144}
        height={28}
        isKey
      />

      <Bars
        x={32}
        lines={[
          [77, 120],
          [89, 104],
        ]}
        isKey
      />

      <Stroke d="M176 50V150" />

      <Stroke
        d="M176 74V96"
        isKey
      />
    </>
  )
}
