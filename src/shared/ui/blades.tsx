import { useEffect, useRef } from 'react'

import { isCalm } from './is-calm'

const BLADE = 84
/** The light is soft, so half the resolution is enough. */
const SCALE = 0.5
const WAVE_MS = 2100
/** The light that is always there, and the orange of the brand that passes in a wave. */
const STILL = '200,200,200'
const WAVE = '236,124,66'

type Glow = {
  x: number
  y: number
  radius: number
  /** Where the light changes, from the center out, and how strong it is there. */
  stops: readonly (readonly [number, number])[]
  color?: string
}

const SOFT = [
  [0, 0.38],
  [1, 0],
] as const

/** The orange corner of a warm page. */
const HOT = [
  [0, 0.62],
  [0.5, 0.26],
  [1, 0],
] as const

type Painter = {
  context: CanvasRenderingContext2D
  shutter: HTMLCanvasElement
  width: number
  height: number
}

/** The shutter: slats at 45°, the cut of the mark. Each one is lit at an edge and fades across. */
const createShutter = (width: number, height: number) => {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')

  canvas.width = Math.round(width * SCALE)
  canvas.height = Math.round(height * SCALE)

  if (context === null) return canvas

  context.scale(SCALE, SCALE)

  for (let start = 0; start < width + height; start += BLADE) {
    const end = start + BLADE
    const slat = context.createLinearGradient(start / 2, start / 2, end / 2, end / 2)

    slat.addColorStop(0, 'rgba(0,0,0,.95)')
    slat.addColorStop(0.06, 'rgba(0,0,0,.42)')
    slat.addColorStop(1, 'rgba(0,0,0,.02)')
    context.fillStyle = slat
    context.beginPath()
    context.moveTo(start, 0)
    context.lineTo(end, 0)
    context.lineTo(end - height, height)
    context.lineTo(start - height, height)
    context.fill()
  }

  return canvas
}

const paint = (
  { context, shutter, width, height }: Painter,
  { wave, isWarm }: { wave: number; isWarm: boolean },
) => {
  const reach = Math.max(width * 0.42, 280)

  const glow = ({ x, y, radius, stops, color = STILL }: Glow) => {
    const light = context.createRadialGradient(x, y, 0, x, y, radius)

    for (const [stop, alpha] of stops) light.addColorStop(stop, `rgba(${color},${alpha})`)

    context.fillStyle = light
    context.fillRect(0, 0, width, height)
  }

  context.setTransform(SCALE, 0, 0, SCALE, 0, 0)
  context.globalCompositeOperation = 'source-over'
  context.clearRect(0, 0, width, height)
  context.globalCompositeOperation = 'lighter'

  glow({ x: width * 0.06, y: height * 0.3, radius: reach, stops: SOFT })
  glow({
    x: width * 0.94,
    y: height * (isWarm ? 0.3 : 0.68),
    radius: isWarm ? reach * 1.2 : reach,
    stops: isWarm ? HOT : SOFT,
    color: isWarm ? WAVE : STILL,
  })

  if (wave > 0 && wave < 1) {
    const radius = wave * Math.hypot(width, height) * 0.62 + 170
    const ring = Math.max(0, 1 - 150 / radius)

    glow({
      x: width / 2,
      y: height * 0.36,
      radius,
      stops: [
        [Math.max(0, ring - 0.3), 0],
        [ring, 0.75 * Math.sin(Math.PI * wave)],
        [1, 0],
      ],
      color: WAVE,
    })
  }

  context.setTransform(1, 0, 0, 1, 0, 0)
  context.globalCompositeOperation = 'destination-in'
  context.drawImage(shutter, 0, 0)
}

type BladesProps = {
  /** A new value sends one wave of light across the page. */
  pulse?: string | number | boolean | undefined
  /** The light at the right is the orange of the brand. */
  isWarm?: boolean
  className?: string
}

/** The background of the brand: light behind slats cut like the mark. Still, but for the waves. */
export const Blades = ({ pulse, isWarm = false, className = '' }: BladesProps) => {
  const ref = useRef<HTMLCanvasElement>(null)
  const painter = useRef<Painter | null>(null)

  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d') ?? null

    if (canvas === null || context === null) return

    const observer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = canvas

      if (width === 0 || height === 0) return

      canvas.width = Math.round(width * SCALE)
      canvas.height = Math.round(height * SCALE)
      painter.current = { context, shutter: createShutter(width, height), width, height }
      paint(painter.current, { wave: 0, isWarm })
    })

    observer.observe(canvas)

    return () => observer.disconnect()
  }, [isWarm])

  useEffect(() => {
    if (pulse === undefined || isCalm()) return

    const start = performance.now()
    let frame = 0

    const step = (now: number) => {
      const wave = Math.max(0, (now - start) / WAVE_MS)

      if (painter.current !== null) paint(painter.current, { wave, isWarm })

      if (wave < 1) frame = requestAnimationFrame(step)
    }

    frame = requestAnimationFrame(step)

    return () => cancelAnimationFrame(frame)
  }, [pulse, isWarm])

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 -z-1 size-full fading-foot ${className}`}
    />
  )
}
