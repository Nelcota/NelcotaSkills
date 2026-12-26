import { HIGHLIGHT_ARTS } from '#contract'
import { loadCatalog, type Skill } from '#core'

import { pickFeatured, toMenu, toSummary } from '../catalog.service'
import type {
  AuditScene,
  HighlightCard,
  HomeData,
  InstallStory,
  NewsItem,
  SkillsMenuData,
  SkillSummary,
} from '../catalog.types'

/** The card beside the audit names this many skills of the category. */
const MAX_NEIGHBORS = 3

/** The highlight cards fill a grid of one tall card and four small ones. */
const MAX_HIGHLIGHTS = 5

const MAX_NEWS = 4

const readScenes = (
  skills: readonly Skill[],
  summaries: readonly SkillSummary[],
): AuditScene[] => {
  const scenes = skills.flatMap(({ name, page }) => {
    const audit = page?.audit ?? null

    if (page === null || audit === null) return []

    const { category, isFeatured } = page
    const others = summaries.filter(
      (skill) => skill.category === category && skill.name !== name,
    )
    const shown = new Set([name, ...others.slice(0, MAX_NEIGHBORS - 1).map((it) => it.name)])
    const neighbors = summaries
      .filter((skill) => shown.has(skill.name))
      .map((skill) => ({ name: skill.name, icon: skill.icon }))

    return [{ name, category, neighbors, audit, isFeatured }]
  })

  return scenes
    .toSorted((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
    .map(({ name, category, neighbors, audit }) => ({ name, category, neighbors, audit }))
}

const readHighlights = (skills: readonly Skill[]): HighlightCard[] => {
  const cards = skills.flatMap(({ name, page }) => {
    const card = page?.highlight ?? null

    if (card === null) return []

    return [{ ...card, name }]
  })

  return cards
    .toSorted((a, b) => HIGHLIGHT_ARTS.indexOf(a.art) - HIGHLIGHT_ARTS.indexOf(b.art))
    .slice(0, MAX_HIGHLIGHTS)
}

const readNews = (skills: readonly Skill[]): NewsItem[] => {
  const news = skills.flatMap(({ name, page }) => {
    const item = page?.news ?? null

    if (item === null) return []

    return [{ ...item, name }]
  })

  return news.toSorted((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_NEWS)
}

const readStory = (
  skills: readonly Skill[],
  summaries: readonly SkillSummary[],
): InstallStory | null => {
  const featured = pickFeatured(summaries)
  const skill = skills.find(({ name }) => name === featured?.name)

  if (skill === undefined) return null

  return {
    name: skill.name,
    prompt: skill.showcases[0]?.prompt ?? null,
    audit: skill.page?.audit ?? null,
  }
}

/** Runs at build time, on the catalog read once. */
export const readHome = async (): Promise<HomeData> => {
  const { skills } = await loadCatalog(process.env)
  const summaries = skills.map(toSummary)

  return {
    skills: summaries,
    scenes: readScenes(skills, summaries),
    highlights: readHighlights(skills),
    news: readNews(skills),
    story: readStory(skills, summaries),
  }
}

/** Only what the navbar menu and the footer show, for every page. */
export const readSkillsMenu = async (): Promise<SkillsMenuData> => {
  const { skills } = await loadCatalog(process.env)

  return toMenu(skills.map(toSummary))
}
