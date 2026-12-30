const BLADE = 74
/** The light is soft, so half the resolution is enough. */
const SCALE = 0.5
const WAVE_MS = 2100
const FRAME_MS = 30

type Color = readonly [number, number, number]

type Wave = { startedAt: number; colors: readonly Color[] }

type Glow = { x: number; y: number; radius: number; color: string; strength: number }

const write = (color: readonly number[]) => color.map(Math.round).join(',')

/** The light behind the page never gets to the full color: only the wave does. */
const soften = (color: Color): Color => [
  color[0] * 0.62 + 52,
  color[1] * 0.62 + 52,
  color[2] * 0.62 + 52,
]

/** The shutter: slats at 45°, the cut of the mark. Each one is lit at an edge and fades across. */
const drawShutter = (width: number, height: number) => {
  const canvas = document.createElement('canvas')

  canvas.width = Math.round(width * SCALE)
  canvas.height = Math.round(height * SCALE)

  const context = canvas.getContext('2d')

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

/**
 * Light behind slats that drifts slowly. When the assistant of the title changes, a wave in its
 * color crosses the page. Nothing follows the mouse.
 */
export class Lights {
  readonly #canvas: HTMLCanvasElement
  readonly #context: CanvasRenderingContext2D
  readonly #isStill: boolean
  readonly #sizes = new ResizeObserver(() => this.#measure())
  readonly #sight = new IntersectionObserver((entries) => this.#see(entries))
  #shutter: HTMLCanvasElement | null = null
  #width = 0
  #height = 0
  #isSeen = false
  #frame = 0
  #paintedAt = 0
  #color: number[] = [150, 150, 150]
  #target: Color = [150, 150, 150]
  #waves: Wave[] = []

  constructor(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D, isStill: boolean) {
    this.#canvas = canvas
    this.#context = context
    this.#isStill = isStill
    this.#sizes.observe(canvas)
    this.#sight.observe(canvas)
  }

  /** The color of the assistant now in the title. */
  show(colors: readonly Color[]) {
    const [first] = colors

    if (first === undefined) return

    this.#target = soften(first)

    if (!this.#isStill && this.#isSeen) {
      this.#waves.push({ startedAt: performance.now(), colors })
    }
  }

  stop() {
    cancelAnimationFrame(this.#frame)
    this.#sizes.disconnect()
    this.#sight.disconnect()
  }

  #see(entries: IntersectionObserverEntry[]) {
    this.#isSeen = entries.at(-1)?.isIntersecting ?? false

    if (this.#isSeen && !this.#isStill && this.#frame === 0) {
      this.#frame = requestAnimationFrame((now) => this.#step(now))
    }
  }

  #measure() {
    this.#width = this.#canvas.clientWidth
    this.#height = this.#canvas.clientHeight

    if (this.#width === 0 || this.#height === 0) return

    this.#canvas.width = Math.round(this.#width * SCALE)
    this.#canvas.height = Math.round(this.#height * SCALE)
    this.#shutter = drawShutter(this.#width, this.#height)
    this.#paint(0)
  }

  #step(now: number) {
    if (!this.#isSeen) {
      this.#frame = 0

      return
    }

    this.#frame = requestAnimationFrame((next) => this.#step(next))

    if (now - this.#paintedAt < FRAME_MS) return

    this.#paintedAt = now
    this.#color = this.#color.map((value, index) => {
      return value + ((this.#target[index] ?? value) - value) * 0.05
    })
    this.#waves = this.#waves.filter(({ startedAt }) => now - startedAt < WAVE_MS)
    this.#paint(now)
  }

  #glow({ x, y, radius, color, strength }: Glow) {
    const light = this.#context.createRadialGradient(x, y, 0, x, y, radius)

    light.addColorStop(0, `rgba(${color},${strength})`)
    light.addColorStop(1, `rgba(${color},0)`)
    this.#context.fillStyle = light
    this.#context.fillRect(0, 0, this.#width, this.#height)
  }

  #ring(wave: Wave, now: number) {
    const part = Math.max(0, (now - wave.startedAt) / WAVE_MS)
    const radius = part * Math.hypot(this.#width, this.#height) * 0.62 + 60
    const rise = Math.sin(Math.PI * Math.min(1, part * 1.02 + 0.04)) ** 0.8
    const strength = 0.95 * rise * (1 - part * 0.55) * 0.75
    const count = wave.colors.length
    // A mark of several colors opens as several rings, side by side.
    const apart = count > 1 ? radius * 0.45 : 0

    for (const [index, color] of wave.colors.entries()) {
      const angle = (index / count) * Math.PI * 2 - 0.8
      const x = this.#width / 2 + Math.cos(angle) * apart
      const y = this.#height * 0.42 + Math.sin(angle) * apart
      const inner = Math.max(0, radius - 190)
      const light = this.#context.createRadialGradient(x, y, inner, x, y, radius + 110)

      light.addColorStop(0, `rgba(${write(color)},0)`)
      light.addColorStop(0.62, `rgba(${write(color)},${strength})`)
      light.addColorStop(1, `rgba(${write(color)},0)`)
      this.#context.fillStyle = light
      this.#context.fillRect(0, 0, this.#width, this.#height)
    }
  }

  #paint(now: number) {
    const context = this.#context
    const time = now / 1000
    const radius = Math.max(this.#width * 0.42, 320)
    const color = write(this.#color)

    context.setTransform(SCALE, 0, 0, SCALE, 0, 0)
    context.globalCompositeOperation = 'source-over'
    context.clearRect(0, 0, this.#width, this.#height)
    context.globalCompositeOperation = 'lighter'
    this.#glow({
      x: this.#width * (0.1 + 0.05 * Math.sin(time * 0.21)),
      y: this.#height * (0.3 + 0.12 * Math.cos(time * 0.17)),
      radius,
      color,
      strength: 0.62,
    })
    this.#glow({
      x: this.#width * (0.9 + 0.05 * Math.cos(time * 0.19)),
      y: this.#height * (0.62 + 0.12 * Math.sin(time * 0.23)),
      radius,
      color,
      strength: 0.62,
    })

    for (const wave of this.#waves) this.#ring(wave, now)

    context.setTransform(1, 0, 0, 1, 0, 0)
    context.globalCompositeOperation = 'destination-in'

    if (this.#shutter !== null) context.drawImage(this.#shutter, 0, 0)
  }
}
