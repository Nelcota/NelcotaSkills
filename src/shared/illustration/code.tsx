import { Bars, Box, Stroke } from './pieces'

/** Lines written by hand, replaced by a piece that already exists. */
export const DocumentDrawing = () => {
  return (
    <>
      <Box
        x={28}
        y={52}
        width={58}
        height={78}
        isGhost
      />

      <Bars
        x={38}
        lines={[
          [64, 38],
          [78, 30],
          [92, 38],
          [106, 24],
        ]}
        isFaint
      />

      <Stroke d="M94 84h14M103 79l5 5-5 5" />

      <Box
        x={116}
        y={62}
        width={56}
        height={44}
        isKey
      />

      <Bars
        x={126}
        lines={[
          [74, 36],
          [88, 24],
        ]}
        isKey
      />
    </>
  )
}

/** One change that reaches every place it has to. */
export const TargetDrawing = () => {
  return (
    <>
      <Stroke d="M82 78L60 64M118 78l22-14M82 98l-22 16M118 98l22 16" />

      <Box
        x={28}
        y={50}
        width={32}
        height={22}
      />

      <Box
        x={140}
        y={50}
        width={32}
        height={22}
      />

      <Box
        x={28}
        y={104}
        width={32}
        height={22}
      />

      <Box
        x={140}
        y={104}
        width={32}
        height={22}
      />

      <Box
        x={80}
        y={70}
        width={40}
        height={36}
        isKey
      />

      <Stroke
        d="M92 88l5 5 10-11"
        isKey
      />
    </>
  )
}

/** Code between its brackets, checked on the way in. */
export const CodeDrawing = () => {
  return (
    <>
      <Stroke d="M46 56L30 74l16 18M154 56l16 18-16 18" />

      <Box
        x={62}
        y={52}
        width={76}
        height={44}
        isKey
      />

      <Bars
        x={72}
        lines={[
          [64, 34],
          [78, 24],
        ]}
        isKey
      />

      <Stroke
        d="M114 74l5 5 9-10"
        isKey
      />

      <Bars
        x={30}
        lines={[
          [110, 96],
          [126, 70],
        ]}
      />
    </>
  )
}
