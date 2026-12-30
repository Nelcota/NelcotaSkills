import { useEffect, useRef } from 'react'

import { isCalm } from '#shared/ui'

import { Lights } from '../lights.canvas'

/** The color of each assistant of the title, in its order. Gemini has four. */
const COLORS = [
  [[217, 119, 87]],
  [[122, 157, 255]],
  [
    [49, 134, 255],
    [249, 69, 67],
    [250, 188, 18],
    [8, 185, 98],
  ],
  [[245, 245, 245]],
  [[245, 245, 245]],
] as const

type HomeLightsProps = {
  /** Which assistant is in the title. */
  assistant: number
}

/** The light behind the header and the opening, in the color of the assistant of the title. */
export const HomeLights = ({ assistant }: HomeLightsProps) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const lights = useRef<Lights | null>(null)

  useEffect(() => {
    const context = canvas.current?.getContext('2d') ?? null

    if (canvas.current === null || context === null) return

    const made = new Lights(canvas.current, context, isCalm())

    lights.current = made

    return () => made.stop()
  }, [])

  useEffect(() => {
    lights.current?.show(COLORS[assistant] ?? COLORS[0])
  }, [assistant])

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      className="home-lights print:hidden"
    />
  )
}
