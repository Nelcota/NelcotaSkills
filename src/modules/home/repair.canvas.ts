const BLADES = 16
const DELAY_MS = 75
const BLADE_MS = 520
const FIRST_WAIT_MS = 650
const AGAIN_WAIT_MS = 500
/** How much of the picture has to be on the screen before it is put right. */
const IN_VIEW = 0.45
const MAX_DENSITY = 2

type Pair = { wrong: ImageBitmap; right: ImageBitmap }

/** The two pictures of the page, for a computer and for a phone. */
export type RepairSources = {
  wide: { wrong: string; right: string }
  narrow: { wrong: string; right: string }
}

/** As a file, not as an <img>: from a file the browser makes the picture out of the main thread. */
const load = async (src: string) => {
  const response = await fetch(src)

  if (!response.ok) throw new Error(`${src} answered ${String(response.status)}`)

  return response.blob()
}

/**
 * A page full of common mistakes and the same page without them: once it is on the screen, slats
 * change one for the other. It does not follow the scroll, so it never weighs on it.
 */
export class Repair {
  readonly #canvas: HTMLCanvasElement
  readonly #context: CanvasRenderingContext2D
  readonly #sources: RepairSources
  readonly #isStill: boolean
  readonly #narrow = matchMedia('(max-width: 700px)')
  readonly #sizes = new ResizeObserver(() => {
    this.#fit().catch(() => undefined)
  })
  readonly #sight = new IntersectionObserver((entries) => this.#see(entries), {
    threshold: [0, IN_VIEW],
  })
  /** The pictures weigh as much as the rest of the page: they come when the person gets close. */
  readonly #approach = new IntersectionObserver(
    (entries) => {
      if (entries.at(-1)?.isIntersecting !== true) return

      this.#approach.disconnect()
      this.#isClose = true
      this.#reload()
    },
    { rootMargin: '100% 0px' },
  )
  #isClose = false
  #images: { wrong: Blob; right: Blob } | null = null
  #pair: Pair | null = null
  #startedAt = 0
  #timer: ReturnType<typeof setTimeout> | undefined
  #frame = 0
  #isSeen = false

  constructor(
    canvas: HTMLCanvasElement,
    context: CanvasRenderingContext2D,
    options: { sources: RepairSources; isStill: boolean },
  ) {
    this.#canvas = canvas
    this.#context = context
    this.#sources = options.sources
    this.#isStill = options.isStill
    this.#narrow.addEventListener('change', this.#reload)
    this.#sight.observe(canvas)
    this.#approach.observe(canvas)
  }

  again() {
    this.#begin(AGAIN_WAIT_MS)
  }

  stop() {
    clearTimeout(this.#timer)
    cancelAnimationFrame(this.#frame)
    this.#narrow.removeEventListener('change', this.#reload)
    this.#sizes.disconnect()
    this.#sight.disconnect()
    this.#approach.disconnect()
    this.#forget()
  }

  readonly #reload = () => {
    if (!this.#isClose) return

    this.#load().catch(() => undefined)
  }

  async #load() {
    const { wrong, right } = this.#narrow.matches ? this.#sources.narrow : this.#sources.wide
    const images = await Promise.all([load(wrong), load(right)]).catch(() => null)

    if (images === null) return

    this.#images = { wrong: images[0], right: images[1] }
    this.#forget()
    // Observing says the size at once, and that is what draws the first time.
    this.#sizes.observe(this.#canvas)
  }

  /** The pixels of a picture wait for this: they are not of the page's own memory. */
  #forget() {
    this.#pair?.wrong.close()
    this.#pair?.right.close()
    this.#pair = null
  }

  /** The pictures are made in the size of the screen ahead of time, out of the way of the scroll. */
  async #fit() {
    const density = Math.min(MAX_DENSITY, devicePixelRatio)
    const width = Math.round(this.#canvas.clientWidth * density)
    const height = Math.round(this.#canvas.clientHeight * density)

    if (this.#images === null || width === 0 || height === 0) return

    const size = { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' } as const
    const [wrong, right] = await Promise.all([
      createImageBitmap(this.#images.wrong, size),
      createImageBitmap(this.#images.right, size),
    ])
    const isFirst = this.#pair === null

    this.#forget()

    this.#pair = { wrong, right }
    this.#canvas.width = width
    this.#canvas.height = height
    this.#paint(this.#isStill ? Infinity : this.#elapsed())

    if (isFirst && this.#isSeen) this.#begin(FIRST_WAIT_MS)
  }

  #elapsed() {
    return this.#startedAt === 0 ? 0 : performance.now() - this.#startedAt
  }

  #see(entries: IntersectionObserverEntry[]) {
    const entry = entries.at(-1)

    if (entry === undefined) return

    const wasSeen = this.#isSeen

    this.#isSeen = entry.intersectionRatio >= IN_VIEW || (wasSeen && entry.isIntersecting)

    if (this.#isSeen === wasSeen) return

    if (this.#isSeen) {
      this.#begin(FIRST_WAIT_MS)

      return
    }

    this.#rewind()
  }

  /** Out of sight it goes back to the start, so it plays again the next time. */
  #rewind() {
    if (this.#isStill) return

    clearTimeout(this.#timer)
    this.#startedAt = 0
    this.#paint(0)
  }

  #begin(wait: number) {
    if (this.#isStill || this.#pair === null) return

    clearTimeout(this.#timer)
    this.#startedAt = 0
    this.#paint(0)
    this.#timer = setTimeout(() => {
      this.#startedAt = performance.now()
      cancelAnimationFrame(this.#frame)
      this.#frame = requestAnimationFrame(this.#step)
    }, wait)
  }

  readonly #step = () => {
    if (this.#startedAt === 0 || !this.#isSeen) return

    const isDone = this.#paint(this.#elapsed())

    if (!isDone) this.#frame = requestAnimationFrame(this.#step)
  }

  #clip(from: number, to: number) {
    const { height } = this.#canvas

    this.#context.beginPath()
    this.#context.moveTo(from, 0)
    this.#context.lineTo(to, 0)
    this.#context.lineTo(to - height, height)
    this.#context.lineTo(from - height, height)
    this.#context.closePath()
    this.#context.clip()
  }

  #blade(index: number, time: number) {
    const { width, height } = this.#canvas
    const thickness = (width + height) / BLADES
    const part = Math.min(1, (time - index * DELAY_MS) / BLADE_MS)
    const eased = 1 - (1 - part) ** 4
    const shift = (index % 2 === 0 ? -1 : 1) * (1 - eased) * thickness * 1.5

    this.#context.save()
    this.#context.translate(shift, -shift)
    this.#clip(index * thickness, (index + 1) * thickness + 0.6)
    this.#context.globalAlpha = Math.min(1, eased * 2.5)

    if (this.#pair !== null) this.#context.drawImage(this.#pair.right, 0, 0, width, height)

    this.#context.restore()
  }

  /** The page after so many milliseconds. True once there is nothing left to change. */
  #paint(time: number) {
    if (this.#pair === null) return true

    const { width, height } = this.#canvas
    const isDone = time >= BLADES * DELAY_MS + BLADE_MS

    this.#context.setTransform(1, 0, 0, 1, 0, 0)
    this.#context.drawImage(isDone ? this.#pair.right : this.#pair.wrong, 0, 0, width, height)

    if (isDone) return true

    for (let index = 0; index < BLADES && time > index * DELAY_MS; index += 1) {
      this.#blade(index, time)
    }

    return false
  }
}
