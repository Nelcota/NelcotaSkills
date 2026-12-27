import { type MediaSize, publicUrl, type PublishedFile } from '#contract'

import type {
  CodeLine,
  PreviewView,
  ShowcaseView,
  SideView,
  SkillPreview,
} from './showcase.types'

type SourceSide =
  | { kind: 'markdown'; file: string; text: string }
  | { kind: 'image'; file: string; size: MediaSize | null; files: readonly PublishedFile[] }

type SourceShowcase = {
  slug: string
  title: string
  prompt: string
  caption: string | null
  before: SourceSide
  after: SourceSide
}

type ViewTools = {
  renderMarkdown: (text: string) => string
}

/** Which side of the example; only the after side types itself in, so only it needs the text. */
type SideRole = 'before' | 'after'

// Browsers without srcset support, and the first paint before sizes resolve, get this width.
const FALLBACK_WIDTH = 1280

const urlOf = (file: PublishedFile | undefined) =>
  file === undefined ? '' : publicUrl(file.path)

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

const toSide = (side: SourceSide, role: SideRole, tools: ViewTools): SideView => {
  if (side.kind === 'image') {
    const src = urlOf(pickFallback(side.files))

    if (side.file.toLowerCase().endsWith('.webm')) {
      return { kind: 'video', src, size: side.size }
    }

    return { kind: 'image', src, srcSet: toSrcSet(side.files), size: side.size }
  }

  const html = tools.renderMarkdown(side.text)

  if (role === 'before') return { kind: 'markdown', html, text: null }

  return { kind: 'markdown', html, text: side.text }
}

export const toShowcaseView = (showcase: SourceShowcase, tools: ViewTools): ShowcaseView => ({
  slug: showcase.slug,
  title: showcase.title,
  prompt: showcase.prompt,
  caption: showcase.caption,
  before: toSide(showcase.before, 'before', tools),
  after: toSide(showcase.after, 'after', tools),
})

const FENCE = /^```.*\n([\s\S]*?)^```/m

/** What a preview has room for. */
const MAX_CODE_LINES = 4

const isWorthShowing = (line: string) => {
  // Removed lines are what the skill took away, and a lone "..." only marks a cut.
  return !line.startsWith('-') && /[^\s+.]/.test(line)
}

/** The first lines of code in an answer, without the ones it removed. */
export const codeExcerpt = (text: string): CodeLine[] => {
  const code = FENCE.exec(text)?.[1] ?? ''

  return code
    .split(/\r?\n/)
    .filter((line) => isWorthShowing(line))
    .slice(0, MAX_CODE_LINES)
    .map((line) => ({
      text: line.startsWith('+') ? line.slice(1) : line,
      isAdded: line.startsWith('+'),
    }))
}

const toPreviewView = (side: SideView): PreviewView => {
  if (side.kind !== 'markdown') return side

  return { kind: 'code', lines: codeExcerpt(side.text ?? '') }
}

export const toPreview = (name: string, showcase: ShowcaseView): SkillPreview => ({
  name,
  title: showcase.title,
  before: showcase.before.kind === 'image' ? showcase.before : null,
  after: toPreviewView(showcase.after),
})

const TYPING_MS_PER_CHARACTER = 14
const MAX_TYPING_MS = 2800

/** How long typing the whole text takes: steady for short answers, capped for long ones. */
export const typingDuration = (length: number) => {
  if (!Number.isFinite(length) || length <= 0) return 0

  return Math.min(length * TYPING_MS_PER_CHARACTER, MAX_TYPING_MS)
}

/** How many characters are visible after `elapsed` milliseconds. */
export const typedLength = (length: number, elapsed: number) => {
  const duration = typingDuration(length)

  if (duration === 0 || elapsed >= duration) return Math.max(length, 0)

  if (elapsed <= 0) return 0

  return Math.floor((elapsed / duration) * length)
}

/** The example that comes after this one, wrapping to the first; null with only one. */
export const nextShowcase = (showcases: readonly ShowcaseView[], index: number) => {
  if (showcases.length < 2) return null

  return showcases[(index + 1) % showcases.length] ?? null
}

/**
 * Whether the panel moves on its own and so needs a pause: the examples take turns when there
 * are several, and recordings loop even when there is only one.
 */
export const hasMotion = (showcases: readonly ShowcaseView[]) => {
  if (showcases.length > 1) return true

  return showcases.some(
    (showcase) => showcase.before.kind === 'video' || showcase.after.kind === 'video',
  )
}

/** A picture taller than it is wide, such as a phone screen: two fit side by side. */
export const isTall = (size: MediaSize | null) => size !== null && size.height > size.width

/** The tab of a skill on the home page, which names the panel under it. */
export const featuredTabId = (name: string) => `featured-${name}`
