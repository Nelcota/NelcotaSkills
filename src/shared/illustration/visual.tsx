import { Bar, Bars, Box, Stroke } from './pieces'

/** Faint text on one side, and the same lines easy to read on the other. */
export const ContrastDrawing = () => {
  return (
    <>
      <Stroke d="M100 40V150" />

      <Bars
        x={30}
        lines={[
          [58, 52],
          [74, 40],
          [90, 46],
        ]}
        isFaint
      />

      <Box
        x={112}
        y={50}
        width={62}
        height={56}
        isKey
      />

      <Bars
        x={122}
        lines={[
          [62, 42],
          [76, 30],
          [90, 36],
        ]}
        isKey
      />
    </>
  )
}

/** One box brought back to the line its neighbors share. */
export const AlignDrawing = () => {
  return (
    <>
      <Box
        x={44}
        y={50}
        width={92}
        height={20}
      />

      <Box
        x={62}
        y={80}
        width={92}
        height={20}
        isGhost
      />

      <Box
        x={44}
        y={80}
        width={92}
        height={20}
        isKey
      />

      <Box
        x={44}
        y={110}
        width={92}
        height={20}
      />

      <Stroke
        d="M36 46V150"
        isKey
      />
    </>
  )
}

/** A side menu with every item on the same column, one of them open. */
export const SidebarDrawing = () => {
  return (
    <>
      <Stroke d="M80 40V150" />

      <Bar
        x={32}
        y={56}
        width={32}
      />

      <Box
        x={24}
        y={70}
        width={46}
        height={20}
        isKey
      />

      <Bar
        x={32}
        y={77}
        width={26}
        isKey
      />

      <Bar
        x={32}
        y={98}
        width={30}
      />

      <Box
        x={92}
        y={52}
        width={82}
        height={30}
      />

      <Box
        x={92}
        y={92}
        width={82}
        height={30}
      />
    </>
  )
}
