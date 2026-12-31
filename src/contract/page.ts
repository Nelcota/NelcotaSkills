/** The icons a skill may name in showcase/<skill>/pagina.md. The site draws each with its own set. */
export const SKILL_ICONS = [
  'align',
  'back',
  'bolt',
  'check',
  'code',
  'contrast',
  'document',
  'folder',
  'form',
  'keyboard',
  'list',
  'pointer',
  'sidebar',
  'signal',
  'target',
] as const

export type SkillIcon = (typeof SKILL_ICONS)[number]

/**
 * The pictures a highlight card of the home page may ask for, in the order the cards come. `photo`
 * is the large one, and shows the skill's own example as it was without the skill.
 */
export const HIGHLIGHT_ARTS = ['photo', 'halo', 'reader', 'sticker', 'horizon'] as const

type HighlightArt = (typeof HIGHLIGHT_ARTS)[number]

/** One thing a real run of the skill measured. Equal before and after means it was fine all along. */
type AuditRow = {
  item: string
  place: string
  before: string
  after: string
}

/** What a real run of the skill found and fixed, shown as a table at the top of its page. */
export type SkillAudit = {
  /** The heads of the item, place and result columns. */
  columns: { item: string; place: string; result: string }
  rows: AuditRow[]
  /** The whole count, when the rows only group it. */
  count: { before: number; after: number; label: string } | null
}

/** A card of the home page: what went unnoticed, and the number that shows it. */
export type SkillHighlight = {
  text: string
  value: string
  art: HighlightArt
  /** The words on the label of the `sticker` art. */
  sticker: string | null
}

/** The latest change worth telling about a skill. */
export type SkillNews = {
  /** The day, as YYYY-MM-DD. */
  date: string
  title: string
  text: string
}

/** What a skill does, one step at a time: the verb and what it acts on. */
type SkillStep = {
  verb: string
  text: string
}

/** One thing the skill changed in its example, as it was and as it became. */
export type SkillChange = {
  item: string
  before: string
  after: string
}

/** The skill as the site sells it, from `product` in showcase/<skill>/pagina.md. */
export type SkillProduct = {
  /** Its place in every list, from 1. */
  order: number
  /** The plain name people see, such as "Texto legível". */
  title: string
  /** One sentence with what it does. */
  line: string
  /** When to reach for it. */
  use: string
  isFree: boolean
  /** The showcase folder shown as its before and after. */
  example: string
  /** What each side of the example is called. */
  labels: { before: string; after: string }
  /** What each side of the example shows. */
  captions: { before: string; after: string }
  /** The measured result in one line. */
  result: string
  badge: 'new' | 'updated' | null
  changes: SkillChange[]
  /** Requests ready to paste in the assistant. */
  asks: string[]
  does: SkillStep[]
}
