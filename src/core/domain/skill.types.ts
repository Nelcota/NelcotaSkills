import type {
  MediaSize,
  SkillAudit,
  SkillFinding,
  SkillHighlight,
  SkillIcon,
  SkillNews,
} from '#contract'

export type SkillFile = {
  /** Path inside the skill folder, with forward slashes. */
  path: string
  size: number
}

/** Pictures, plus .webm for a short silent recording of the result being used. */
export type ImageExtension = 'png' | 'jpg' | 'webp' | 'webm'

export type ShowcaseSide =
  | { kind: 'markdown'; file: string; text: string }
  | {
      kind: 'image'
      file: string
      /** Absolute path of the original, read only by the build that publishes it. */
      source: string
      extension: ImageExtension
      /** Null when the header could not be read; the page then waits for the file to size it. */
      size: MediaSize | null
      /** Short hash of the file's bytes, so its published name changes only with its content. */
      hash: string
    }

export type Showcase = {
  slug: string
  title: string
  prompt: string
  /** One line that says what to look at, or null. */
  caption: string | null
  before: ShowcaseSide
  after: ShowcaseSide
}

/** Plain words for the top of the skill page, from showcase/pagina.md. */
export type SkillPage = {
  headline: string
  summary: string
  /** What the skill cares about in a few words, for the menu, or null. */
  tagline: string | null
  /** The group the catalog files the skill under, or null when it names none. */
  category: string | null
  icon: SkillIcon | null
  /** The skill the site offers when it needs just one, such as in the footer. */
  isFeatured: boolean
  /** What the dock of the home page acts out, or null. */
  finding: SkillFinding | null
  audit: SkillAudit | null
  highlight: SkillHighlight | null
  news: SkillNews | null
}

export type Skill = {
  name: string
  description: string
  /** SKILL.md without its frontmatter. */
  body: string
  files: SkillFile[]
  showcases: Showcase[]
  /** Null when the skill has no showcase/pagina.md. */
  page: SkillPage | null
}
