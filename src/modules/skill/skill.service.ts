import { type MediaSize, publicUrl, type PublishedFile, type SkillChange } from '#contract'
import { ASSISTANTS } from '#shared/ui'

import type { ExampleSide, SkillLink, SkillView } from './skill.types'

export type SourceSide =
  | { kind: 'markdown'; text: string }
  | { kind: 'image'; size: MediaSize | null; files: readonly PublishedFile[] }

// Browsers without srcset support, and the first paint before sizes resolve, get this width.
const FALLBACK_WIDTH = 1280

/** The widest file up to the fallback width, or the first one when all are wider or unscaled. */
const pickFallback = (files: readonly PublishedFile[]) => {
  const fitting = files.filter((file) => file.width !== null && file.width <= FALLBACK_WIDTH)

  return fitting.at(-1) ?? files[0]
}

/** The scaled files as a srcset; null when there is nothing to choose between. */
const toSrcSet = (files: readonly PublishedFile[]) => {
  const candidates = files.flatMap((file) =>
    file.width === null ? [] : [`${publicUrl(file.path)} ${file.width}w`],
  )

  if (candidates.length < 2) return null

  return candidates.join(', ')
}

export const toExampleSide = (
  side: SourceSide,
  renderMarkdown: (text: string) => string,
): ExampleSide => {
  if (side.kind === 'markdown') return { kind: 'code', html: renderMarkdown(side.text) }

  const file = pickFallback(side.files)

  return {
    kind: 'image',
    src: file === undefined ? '' : publicUrl(file.path),
    srcSet: toSrcSet(side.files),
    size: side.size,
  }
}

export const toSkillLink = ({
  name,
  title,
  line,
  icon,
  category,
  isFree,
}: SkillView): SkillLink => ({
  icon,
  category,
  name,
  title,
  line,
  isFree,
})

/** The skills on both sides of one, going around at the ends. */
export const findNeighbors = <Item extends { name: string }>(
  skills: readonly Item[],
  name: string,
) => {
  const index = skills.findIndex((skill) => skill.name === name)

  if (index === -1) return null

  const previous = skills.at(index - 1)
  const next = skills[(index + 1) % skills.length]

  if (previous === undefined || next === undefined) return null

  return { index, previous, next }
}

/** 1 when the change goes forward and -1 when it goes back. The ends of the list are neighbors. */
export const slideDirection = (from: number, to: number, count: number): -1 | 1 => {
  if ((from + 1) % count === to) return 1

  if ((to + 1) % count === from) return -1

  return to > from ? 1 : -1
}

// A table this long opens with a few rows and a button for the others.
const MAX_CHANGES = 5
const FIRST_CHANGES = 4

/** The changes to show at first, and how many are left for the button. */
export const foldChanges = (changes: readonly SkillChange[], isOpen: boolean) => {
  if (changes.length <= MAX_CHANGES) return { rows: changes, hiddenCount: 0 }

  const hiddenCount = changes.length - FIRST_CHANGES

  return { rows: isOpen ? changes : changes.slice(0, FIRST_CHANGES), hiddenCount }
}

/** The assistants every skill works with. */
export const WORKS_WITH = [
  ASSISTANTS.claude,
  ASSISTANTS.codex,
  ASSISTANTS.gemini,
  ASSISTANTS.cursor,
  { ...ASSISTANTS.copilot, name: 'GitHub Copilot' },
] as const
