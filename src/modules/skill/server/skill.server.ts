import {
  loadCatalog,
  publishedFiles,
  renderMarkdown,
  type ShowcaseSide,
  type Skill,
} from '#core'

import { type SourceSide, toExampleSide, toSkillLink } from '../skill.service'
import type { SkillLink, SkillView } from '../skill.types'

/** A skill is on the site once its pagina.md has a `product` and the example it names exists. */
const toView = ({ name, page, showcases }: Skill): SkillView[] => {
  const product = page?.product ?? null

  if (page === null || product === null) return []

  const { example, ...rest } = product
  const showcase = showcases.find(({ slug }) => slug === example)

  if (showcase === undefined) {
    throw new Error(`showcase/${name}/pagina.md: product.example "${example}" does not exist`)
  }

  // The same names the skills Vite plugin publishes the files under.
  const toSource = (side: ShowcaseSide): SourceSide => {
    if (side.kind === 'markdown') return side

    return { ...side, files: publishedFiles(name, example, side) }
  }

  const { icon, category, news } = page

  return [
    {
      ...rest,
      name,
      icon,
      category,
      news,
      before: toExampleSide(toSource(showcase.before), renderMarkdown),
      after: toExampleSide(toSource(showcase.after), renderMarkdown),
    },
  ]
}

/** Runs at build time, on the catalog read once. */
export const readSkillViews = async (): Promise<SkillView[]> => {
  const { skills } = await loadCatalog(process.env)

  return skills.flatMap(toView).toSorted((a, b) => a.order - b.order)
}

export const readSkillLinks = async (): Promise<SkillLink[]> => {
  return (await readSkillViews()).map(toSkillLink)
}
