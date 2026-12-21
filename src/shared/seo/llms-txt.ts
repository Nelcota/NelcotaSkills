import { installCommand, skillPath, skillSourceUrl } from '#contract'
import { t } from '#shared/i18n'

import { toAbsoluteUrl } from './site.ts'

type LlmsSkill = {
  name: string
  description: string
}

/** One line of Markdown: a folded YAML description keeps its line breaks otherwise. */
const toOneLine = (text: string) => {
  return text.replaceAll(/\s+/g, ' ').trim()
}

const skillEntry = ({ name, description }: LlmsSkill) => {
  const install = t('llms.install', { command: installCommand(name) })

  return `- [${name}](${toAbsoluteUrl(skillPath(name))}): ${toOneLine(description)} ${install}`
}

const sourceEntry = ({ name }: LlmsSkill) => {
  return `- [${t('llms.sourceTitle', { name })}](${skillSourceUrl(name)}): ${t('llms.sourceNote')}`
}

const skillSections = (skills: readonly LlmsSkill[]) => {
  if (skills.length === 0) return [`## ${t('llms.skillsHeading')}`, '', t('llms.skillsEmpty')]

  return [
    `## ${t('llms.skillsHeading')}`,
    '',
    ...skills.map(skillEntry),
    '',
    `## ${t('llms.sourcesHeading')}`,
    '',
    ...skills.map(sourceEntry),
  ]
}

/**
 * llms.txt (llmstxt.org): a Markdown map of the site for AI assistants, with every skill, its
 * page, its install command and the raw SKILL.md it installs.
 */
export const buildLlmsTxt = (skills: readonly LlmsSkill[]) => {
  return [
    `# ${t('app.name')}`,
    '',
    `> ${t('app.description')}`,
    '',
    t('llms.intro'),
    '',
    t('llms.installNote'),
    '',
    ...skillSections(skills),
    '',
  ].join('\n')
}
