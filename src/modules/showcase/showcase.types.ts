import type { MediaSize, SkillIcon } from '#contract'

export type SideView =
  | {
      kind: 'markdown'
      html: string
      /** The source text the typing effect plays: only on the after side, null on the before side. */
      text: string | null
    }
  | {
      kind: 'image'
      src: string
      /** The same picture at several widths, for the browser to pick from; null with only one. */
      srcSet: string | null
      size: MediaSize | null
    }
  | { kind: 'video'; src: string; size: MediaSize | null }

/** One example: the same prompt run without and with the skill. */
export type ShowcaseView = {
  slug: string
  title: string
  prompt: string
  /** One line that says what to look at, or null. */
  caption: string | null
  before: SideView
  after: SideView
}

/** An example on the home page, with the skill it belongs to. */
export type FeaturedShowcase = {
  name: string
  icon: SkillIcon | null
  showcase: ShowcaseView
}

/** Which result the image viewer shows. */
export type ViewerSide = 'before' | 'after'

/** One picture as the slider, the tiles and the viewer show it. */
export type ViewerImage = {
  src: string
  /** The picture at several widths; null when it was published at only one. */
  srcSet: string | null
  alt: string
  /** Keeps the picture's box ready while it loads, so nothing under it jumps. */
  size: MediaSize | null
}
