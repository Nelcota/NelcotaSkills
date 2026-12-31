import { Bar, Bars, Box, Stroke } from './pieces'

/** Back on the list, with the filter still on. */
export const BackDrawing = () => {
  return (
    <>
      <Box
        x={28}
        y={52}
        width={74}
        height={24}
        isKey
      />

      <Stroke
        d="M50 58l-6 6 6 6M44 64h14"
        isKey
      />

      <Bar
        x={66}
        y={61}
        width={26}
        isKey
      />

      <Box
        x={112}
        y={52}
        width={60}
        height={24}
        isGhost
      />

      <Bars
        x={28}
        lines={[
          [92, 104],
          [108, 84],
          [124, 96],
        ]}
      />
    </>
  )
}

/** A list done, down to the item nobody asked for. */
export const CheckDrawing = () => {
  return (
    <>
      <Box
        x={30}
        y={52}
        width={16}
        height={16}
      />

      <Stroke d="M34 60l3 3 5-6" />

      <Bar
        x={56}
        y={57}
        width={84}
      />

      <Box
        x={30}
        y={78}
        width={16}
        height={16}
      />

      <Stroke d="M34 86l3 3 5-6" />

      <Bar
        x={56}
        y={83}
        width={66}
      />

      <Box
        x={24}
        y={100}
        width={152}
        height={28}
        isKey
      />

      <Stroke
        d="M34 114l4 4 7-8"
        isKey
      />

      <Bar
        x={56}
        y={111}
        width={92}
        isKey
      />
    </>
  )
}

const KEYS = [
  { x: 28, y: 52 },
  { x: 65, y: 52 },
  { x: 139, y: 52 },
  { x: 28, y: 84 },
  { x: 65, y: 84 },
  { x: 102, y: 84 },
  { x: 139, y: 84 },
] as const

/** Keys, with the one that has the focus. */
export const KeyboardDrawing = () => {
  return (
    <>
      {KEYS.map(({ x, y }) => (
        <Box
          key={`${String(x)}-${String(y)}`}
          x={x}
          y={y}
          width={31}
          height={26}
        />
      ))}

      <Box
        x={98}
        y={48}
        width={39}
        height={34}
        isKey
      />

      <Stroke
        d="M109 65h15M119 60l5 5-5 5"
        isKey
      />

      <Box
        x={58}
        y={116}
        width={82}
        height={26}
      />
    </>
  )
}

/** A form that keeps what was typed and points at the right field. */
export const FormDrawing = () => {
  return (
    <>
      <Box
        x={28}
        y={52}
        width={144}
        height={22}
      />

      <Bar
        x={38}
        y={60}
        width={58}
      />

      <Box
        x={28}
        y={84}
        width={144}
        height={26}
        isKey
      />

      <Bar
        x={38}
        y={94}
        width={44}
        isKey
      />

      <Stroke
        d="M90 91v12"
        isKey
      />

      <Box
        x={28}
        y={120}
        width={62}
        height={22}
      />
    </>
  )
}
