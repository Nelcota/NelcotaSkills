import {
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'

import { isCalm } from '#shared/ui'

import { nearestTo, wrapAround } from '../home.service'

const BROKEN_MS = 1300
const SETTLE_MS = 620
const TURN_MS = 6500
/** After a person touches it, it waits before it moves by itself again. */
const REST_MS = 9000

/** Where to scroll so that an item is in the middle. */
const middleOf = (list: HTMLElement, item: HTMLElement) => {
  return item.offsetLeft - list.offsetLeft + item.offsetWidth / 2 - list.clientWidth / 2
}

/** To the same card in another copy, which nobody can tell apart. */
const jumpTo = (list: HTMLElement, index: number) => {
  const item = itemsOf(list)[index]

  if (item === undefined) return

  list.style.scrollSnapType = 'none'
  list.scrollLeft = middleOf(list, item)
}

const itemsOf = (list: HTMLElement) => [...list.querySelectorAll<HTMLElement>(':scope > li')]

/** The arrows of the keyboard walk the row. */
export const readArrow = ({ key }: KeyboardEvent) => {
  if (key === 'ArrowLeft') return -1

  return key === 'ArrowRight' ? 1 : 0
}

type RibbonInput = {
  count: number
  /** The first one in the middle. */
  start: number
  onChoose: (index: number) => void
}

/**
 * A row of cards that never ends: it holds three copies, and goes back to the one in the middle when
 * nobody can see it. The card in the center is the one that is chosen.
 */
export const useRibbon = ({ count, start, onChoose }: RibbonInput) => {
  const list = useRef<HTMLUListElement>(null)
  const { restsUntil, isHeld, rest, hover } = useRest()
  const [center, setCenter] = useState(count + start)
  const { broken, show } = useBroken()

  const go = (index: number, isSmooth = true) => {
    const element = list.current

    if (element === null) return

    const { target, jump } = wrapAround(index, count)
    const to = itemsOf(element)[target]

    if (to === undefined) return

    if (jump !== 0) jumpTo(element, center + jump)

    setCenter(target)
    onChoose(target % count)
    element.scrollTo({
      left: middleOf(element, to),
      behavior: isSmooth && !isCalm() ? 'smooth' : 'instant',
    })
    setTimeout(() => {
      element.style.scrollSnapType = ''
      show(target)
    }, SETTLE_MS)
  }

  const step = (way: number) => {
    rest()
    go(center + way)
  }

  /** The person dragged it: the one that stopped in the middle becomes the chosen one. */
  const onScrollEnd = () => {
    const element = list.current

    if (element === null || restsUntil.current === 0) return

    const places = itemsOf(element).map((item) => middleOf(element, item))
    const nearest = nearestTo(places, element.scrollLeft)

    if (nearest === center) return

    setCenter(nearest)
    onChoose(nearest % count)
    show(nearest)
  }

  useKeptInTheMiddle(list, center)
  useTurning({ list, isHeld, restsUntil, onTurn: () => go(center + 1) })

  return { list, center, broken, go, step, rest, hover, show, onScrollEnd }
}

/** While a person is with it, and for a moment after, it does not move by itself. */
const useRest = () => {
  const restsUntil = useRef(0)
  const isHeld = useRef(false)

  const rest = () => {
    restsUntil.current = performance.now() + REST_MS
  }

  const hover = {
    onPointerEnter: () => {
      isHeld.current = true
    },
    onPointerLeave: () => {
      isHeld.current = false
    },
  }

  return { restsUntil, isHeld, rest, hover }
}

/** The card that shows its mistake, for a moment. */
const useBroken = () => {
  const [broken, setBroken] = useState<number | null>(null)

  useEffect(() => {
    if (broken === null) return

    const timer = setTimeout(() => setBroken(null), BROKEN_MS)

    return () => clearTimeout(timer)
  }, [broken])

  const show = (index: number) => {
    if (!isCalm()) setBroken(index)
  }

  return { broken, show }
}

/** Another width puts the center somewhere else: the row follows it. */
const useKeptInTheMiddle = (list: RefObject<HTMLUListElement | null>, center: number) => {
  useEffect(() => {
    const element = list.current

    if (element === null) return

    const observer = new ResizeObserver(() => {
      const item = itemsOf(element)[center]

      if (item !== undefined) element.scrollLeft = middleOf(element, item)
    })

    observer.observe(element)

    return () => observer.disconnect()
  }, [list, center])
}

type TurningInput = {
  list: RefObject<HTMLUListElement | null>
  isHeld: RefObject<boolean>
  restsUntil: RefObject<number>
  onTurn: () => void
}

/** Moves by itself while it is on the screen and nobody is with it. */
const useTurning = ({ list, isHeld, restsUntil, onTurn }: TurningInput) => {
  const turn = useEffectEvent(onTurn)

  useEffect(() => {
    const element = list.current

    if (element === null || isCalm()) return

    let isSeen = false
    const observer = new IntersectionObserver((entries) => {
      isSeen = entries.at(-1)?.isIntersecting ?? false
    })
    const timer = setInterval(() => {
      const isFree = isSeen && !isHeld.current && performance.now() > restsUntil.current

      if (isFree && !document.hidden) turn()
    }, TURN_MS)

    observer.observe(element)

    return () => {
      observer.disconnect()
      clearInterval(timer)
    }
  }, [list, isHeld, restsUntil])
}
