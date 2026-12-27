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

/** A picture, the only side the home page's stage can compare. */
export type ImageView = Extract<SideView, { kind: 'image' }>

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

/** One line of the code a skill left behind. */
export type CodeLine = {
  text: string
  /** A line the skill's run added, rather than one that was there. */
  isAdded: boolean
}

/** A small look at what a skill delivers: its picture, its recording or its first lines of code. */
export type PreviewView =
  | Exclude<SideView, { kind: 'markdown' }>
  | { kind: 'code'; lines: CodeLine[] }

/** The first example of a skill, for the places that show it small. */
export type SkillPreview = {
  name: string
  title: string
  /** The picture without the skill, or null when the example is not a picture. */
  before: ImageView | null
  after: PreviewView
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
