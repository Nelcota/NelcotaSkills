import type { MediaSize, SkillIcon, SkillNews, SkillProduct } from '#contract'

/** One side of a before and after: a picture, or code already rendered to HTML. */
export type ExampleSide =
  | {
      kind: 'image'
      src: string
      /** The same picture at several widths, for the browser to pick from; null with only one. */
      srcSet: string | null
      size: MediaSize | null
    }
  | { kind: 'code'; html: string }

/** Everything the site shows about a skill, resolved at build time. */
export type SkillView = Omit<SkillProduct, 'example'> & {
  /** The technical name: its folder, its address and its install command. */
  name: string
  icon: SkillIcon | null
  category: string | null
  news: SkillNews | null
  before: ExampleSide
  after: ExampleSide
}

/** What the menu of every page needs. */
export type SkillLink = Pick<
  SkillView,
  'category' | 'icon' | 'isFree' | 'line' | 'name' | 'title'
>
