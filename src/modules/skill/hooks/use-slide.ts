import { useState } from 'react'

import { slideDirection } from '../skill.service'

/**
 * Follows which skill is shown and keeps the one it replaced for the moment it takes to slide
 * away. It works from the name alone, so the arrows, a list and the browser's Back all slide.
 */
export const useSlide = (names: readonly string[], name: string) => {
  const [slide, setSlide] = useState<{
    name: string
    leaving: string | null
    direction: -1 | 1
  }>({ name, leaving: null, direction: 1 })

  if (slide.name !== name) {
    const direction = slideDirection(
      names.indexOf(slide.name),
      names.indexOf(name),
      names.length,
    )

    setSlide({ name, leaving: slide.name, direction })
  }

  const settle = () => setSlide((current) => ({ ...current, leaving: null }))

  return { leaving: slide.leaving, direction: slide.direction, settle }
}
