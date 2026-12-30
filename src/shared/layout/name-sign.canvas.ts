import { LOGO_PATHS } from '#shared/ui'

type Letter = readonly [width: number, path: string | null]

/** NELCOTA drawn with the cut of the mark. The "O" is the mark itself, never altered. */
const LETTERS: readonly Letter[] = [
  [200, 'M0 42A42 42 0 0 1 42 0H72L136 102V0H200V158A42 42 0 0 1 158 200H128L64 98V200H0Z'],
  [164, 'M0 42A42 42 0 0 1 42 0H164V54H64V75H150V125H64V146H164V158A42 42 0 0 1 122 200H0Z'],
  [150, 'M0 42A42 42 0 0 1 42 0H64V136H150V158A42 42 0 0 1 108 200H0Z'],
  [
    180,
    'M0 72A72 72 0 0 1 72 0H180V64H82A18 18 0 0 0 64 82V118A18 18 0 0 0 82 136H180V158A42 42 0 0 1 138 200H72A72 72 0 0 1 0 128Z',
  ],
  [200, null],
  [184, 'M0 42A42 42 0 0 1 42 0H184V64H124V200H60V64H0Z'],
  [
    200,
    'M0 72A72 72 0 0 1 72 0H128A72 72 0 0 1 200 72V200H136V154H64V200H0ZM82 60A18 18 0 0 0 64 78V102H136V78A18 18 0 0 0 118 60Z',
  ],
]

/** Written here, not read from the page: the style sheet may come after the drawing. */
const LIGHT = '#f5f5f5'
const DARK = '#444444'

const GAP = 16
const HEIGHT = 200
/** Room above and below for the slats that are out of place. */
const ROOM = 46
const WIDTH = LETTERS.reduce((sum, [width]) => sum + width + GAP, -GAP)
const SLAT = 62
const COUNT = Math.ceil((WIDTH + HEIGHT) / SLAT)
const STIFFNESS = 280
const DAMPING = 22
const SWEEP_MS = 58
const BREAK_MS = 26

type Slat = {
  shift: number
  speed: number
  light: number
  isRight: boolean
  /** When it turns, and to what. */
  turnsAt: number
  willBeRight: boolean
}

/** How far each slat is from its place while the name is broken: uneven, but always the same. */
const looseShift = (index: number) => {
  return (30 * (Math.sin(index * 0.95 + 0.4) + 0.35 * Math.sin(index * 2.1 + 1))) / 1.2
}

const drawWord = () => {
  const word = new Path2D()
  const mark = HEIGHT / 576
  let left = 0

  for (const [width, path] of LETTERS) {
    if (path !== null) word.addPath(new Path2D(path), new DOMMatrix([1, 0, 0, 1, left, 0]))

    if (path === null) {
      const place = new DOMMatrix([mark, 0, 0, mark, left - 32 * mark, -32 * mark])

      for (const half of LOGO_PATHS) word.addPath(new Path2D(half), place)
    }

    left += width + GAP
  }

  return word
}

/**
 * The name of the company in slats at 45°. Once it is on the screen it puts itself together; a
 * press breaks it, and it puts itself together again.
 */
export class NameSign {
  readonly #canvas: HTMLCanvasElement
  readonly #context: CanvasRenderingContext2D
  readonly #isStill: boolean
  readonly #word = drawWord()
  readonly #sizes = new ResizeObserver(() => this.#measure())
  readonly #sight = new IntersectionObserver((entries) => this.#see(entries), {
    threshold: 0.5,
  })
  readonly #slats: Slat[]
  #light: HTMLCanvasElement | null = null
  #dark: HTMLCanvasElement | null = null
  #width = 0
  #margin = 0
  #scale = 1
  #density = 1
  #frame = 0
  #before = 0
  #isSeen = false
  #timer: ReturnType<typeof setTimeout> | undefined

  constructor(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D, isStill: boolean) {
    this.#canvas = canvas
    this.#context = context
    this.#isStill = isStill
    this.#slats = Array.from({ length: COUNT }, (_, index) => ({
      shift: isStill ? 0 : looseShift(index),
      speed: 0,
      light: isStill ? 1 : 0,
      isRight: isStill,
      turnsAt: 0,
      willBeRight: true,
    }))
    this.#sizes.observe(canvas)
    this.#sight.observe(canvas)
  }

  /** Breaks from the point that was pressed, and comes back together a moment later. */
  break(clientX: number, clientY: number) {
    if (this.#isStill) return

    const box = this.#canvas.getBoundingClientRect()
    const across = clientX - box.left - this.#margin + (clientY - box.top)
    const from = (across - ROOM * this.#scale) / this.#scale / SLAT

    for (const [index, slat] of this.#slats.entries()) {
      slat.willBeRight = false
      slat.turnsAt = performance.now() + Math.abs(index - from) * BREAK_MS + 1
    }

    this.#later(1100)
    this.#wake()
  }

  stop() {
    clearTimeout(this.#timer)
    cancelAnimationFrame(this.#frame)
    this.#sizes.disconnect()
    this.#sight.disconnect()
  }

  #later(wait: number) {
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => {
      for (const [index, slat] of this.#slats.entries()) {
        slat.willBeRight = true
        slat.turnsAt = performance.now() + index * SWEEP_MS + 1
      }

      this.#wake()
    }, wait)
  }

  #see(entries: IntersectionObserverEntry[]) {
    this.#isSeen = entries.at(-1)?.isIntersecting ?? false

    if (this.#isStill) return

    if (this.#isSeen) {
      this.#later(180)

      return
    }

    clearTimeout(this.#timer)

    for (const [index, slat] of this.#slats.entries()) {
      Object.assign(slat, {
        shift: looseShift(index),
        speed: 0,
        light: 0,
        isRight: false,
        turnsAt: 0,
      })
    }

    this.#paint()
  }

  #fill(color: string) {
    const canvas = document.createElement('canvas')
    const size = this.#scale * this.#density

    canvas.width = this.#canvas.width
    canvas.height = this.#canvas.height

    const context = canvas.getContext('2d')

    if (context === null) return canvas

    context.setTransform(size, 0, 0, size, this.#margin * this.#density, ROOM * size)
    context.fillStyle = color
    context.fill(this.#word)

    return canvas
  }

  #measure() {
    const { clientWidth } = this.#canvas

    if (clientWidth === 0 || clientWidth === this.#width) return

    this.#width = clientWidth
    this.#density = Math.min(2, devicePixelRatio)
    this.#margin = Math.max(16, clientWidth * 0.03)
    this.#scale = (clientWidth - 2 * this.#margin) / WIDTH

    const height = (HEIGHT + 2 * ROOM) * this.#scale

    this.#canvas.style.height = `${height}px`
    this.#canvas.width = Math.round(clientWidth * this.#density)
    this.#canvas.height = Math.round(height * this.#density)

    this.#light = this.#fill(LIGHT)
    this.#dark = this.#fill(DARK)
    this.#paint()
  }

  #wake() {
    if (this.#frame !== 0) return

    this.#before = performance.now()
    this.#frame = requestAnimationFrame(this.#step)
  }

  /** Whether it is where it should be, close enough for nobody to see the rest. */
  #isThere({ shift, speed, light }: Slat, target: { shift: number; light: number }) {
    const isPlaced = Math.abs(shift - target.shift) < 0.04 && Math.abs(speed) < 0.4

    return isPlaced && Math.abs(light - target.light) < 0.004
  }

  /** Moves a slat as a spring. False once it is still. */
  #move(slat: Slat, index: number, now: number, time: number) {
    if (slat.turnsAt !== 0 && now >= slat.turnsAt) {
      slat.turnsAt = 0
      slat.isRight = slat.willBeRight
    }

    const target = slat.isRight ? 0 : looseShift(index)
    const light = slat.isRight ? 1 : 0

    slat.speed += (-STIFFNESS * (slat.shift - target) - DAMPING * slat.speed) * time
    slat.shift += slat.speed * time
    slat.light += (light - slat.light) * Math.min(1, time * 14)

    const isStill = this.#isThere(slat, { shift: target, light })

    if (isStill) Object.assign(slat, { shift: target, speed: 0, light })

    return !isStill || slat.turnsAt !== 0
  }

  readonly #step = (now: number) => {
    const time = Math.min(0.016, (now - this.#before) / 1000)
    const moving = this.#slats.filter((slat, index) => this.#move(slat, index, now, time))

    this.#before = now
    this.#paint()
    this.#frame = moving.length > 0 && this.#isSeen ? requestAnimationFrame(this.#step) : 0
  }

  #slat({ shift, light }: Slat, index: number) {
    const context = this.#context
    const size = this.#scale * this.#density
    const left = this.#margin * this.#density
    const top = ROOM * size
    const gap = 5 * size * Math.min(1, Math.abs(shift) / 8)
    const from = index * SLAT * size + gap
    const to = (index + 1) * SLAT * size + 0.8 - gap
    const bottom = (HEIGHT + ROOM) * size

    context.save()
    context.translate(shift * size, -shift * size)
    context.beginPath()
    context.moveTo(left + from + top, 0)
    context.lineTo(left + to + top, 0)
    context.lineTo(left + to - bottom, top + bottom)
    context.lineTo(left + from - bottom, top + bottom)
    context.closePath()
    context.clip()

    if (light < 1 && this.#dark !== null) context.drawImage(this.#dark, 0, 0)

    context.globalAlpha = light

    if (light > 0 && this.#light !== null) context.drawImage(this.#light, 0, 0)

    context.restore()
  }

  #paint() {
    const { width, height } = this.#canvas

    this.#context.setTransform(1, 0, 0, 1, 0, 0)
    this.#context.clearRect(0, 0, width, height)

    const isWhole = this.#slats.every(({ shift, light }) => shift === 0 && light === 1)

    if (isWhole && this.#light !== null) {
      this.#context.drawImage(this.#light, 0, 0)

      return
    }

    for (const [index, slat] of this.#slats.entries()) this.#slat(slat, index)
  }
}
