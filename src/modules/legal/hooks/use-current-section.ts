import { useEffect, useState } from 'react'

import { findCurrentSection } from '../legal.service'

/** The band at the top of the window where a section counts as the one being read. */
const READING_BAND = '0px 0px -80% 0px'

/** The closing line only counts once it is above the room the footer takes: the page is over. */
const END_BAND = '0px 0px -240px 0px'

/** Which section is being read, for the index beside the text. */
export const useCurrentSection = (ids: readonly string[], endId: string) => {
  const [current, setCurrent] = useState(ids[0] ?? null)

  useEffect(() => {
    const visible = new Set<string>()
    let isAtEnd = false

    const update = () => {
      setCurrent(findCurrentSection(ids, { visible, isAtEnd }))
    }

    const sections = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          visible.delete(target.id)

          if (isIntersecting) visible.add(target.id)
        }

        update()
      },
      { rootMargin: READING_BAND },
    )

    const end = new IntersectionObserver(
      (entries) => {
        isAtEnd = entries.at(-1)?.isIntersecting ?? false
        update()
      },
      { rootMargin: END_BAND },
    )

    for (const id of ids) {
      const section = document.getElementById(id)

      if (section !== null) sections.observe(section)
    }

    const closing = document.getElementById(endId)

    if (closing !== null) end.observe(closing)

    return () => {
      sections.disconnect()
      end.disconnect()
    }
  }, [ids, endId])

  return current
}
