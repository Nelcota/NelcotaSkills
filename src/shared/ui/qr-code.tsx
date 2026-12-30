import { buildQr } from '#shared/qr'

const EDGE = 4

const drawPlaces = (rows: readonly (readonly boolean[])[]) => {
  return rows
    .flatMap((row, y) => {
      return row.map((isDark, x) => (isDark ? `M${String(x)} ${String(y)}h1v1h-1z` : ''))
    })
    .join('')
}

type QrCodeProps = {
  code: string
  /** Faded once the code stopped working. */
  isOver?: boolean
  /** What it is for, said aloud. */
  label: string
}

/** A code for the camera of a phone, with the white edge cameras need around it. */
export const QrCode = ({ code, label, isOver = false }: QrCodeProps) => {
  const rows = buildQr(code)
  const side = String(rows.length + EDGE * 2)

  return (
    <svg
      viewBox={`-${String(EDGE)} -${String(EDGE)} ${side} ${side}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={`w-full rounded-box bg-paper text-ink ${isOver ? 'opacity-15' : ''}`}
    >
      <path
        d={drawPlaces(rows)}
        fill="currentColor"
      />
    </svg>
  )
}
