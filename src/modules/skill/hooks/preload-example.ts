import { preload } from 'react-dom'

import type { ExampleSide, SkillView } from '../skill.types'

const preloadSide = (side: ExampleSide, sizes: string) => {
  if (side.kind === 'code') return

  if (side.srcSet === null) {
    preload(side.src, { as: 'image' })

    return
  }

  preload(side.src, { as: 'image', imageSrcSet: side.srcSet, imageSizes: sizes })
}

/** Fetches the pictures of a skill the person is about to open, so they slide in ready. */
export const preloadExample = (skill: SkillView, sizes: string) => {
  preloadSide(skill.before, sizes)
  preloadSide(skill.after, sizes)
}
