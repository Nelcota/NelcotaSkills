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

/** The small drawings that act out what a skill finds. The site has one for each. */
export const SKILL_SCENES = [
  'align',
  'back',
  'contrast',
  'cut',
  'focus',
  'fold',
  'form',
  'list',
  'rename',
  'rewrite',
  'sidebar',
  'signal',
  'spread',
  'types',
] as const

export type SkillScene = (typeof SKILL_SCENES)[number]

/** What the skill found in a real example, in the few words the dock has room for. */
export type SkillFinding = {
  scene: SkillScene
  /** What was wrong, such as the title of a table. */
  item: string
  before: string
  after: string
}

/** One thing a real run of the skill measured. Equal before and after means it was fine all along. */
export type AuditRow = {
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
