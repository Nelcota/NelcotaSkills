import { installCommand } from '#contract'
import { t } from '#shared/i18n'

import type { FreeGuide } from './free.types'

/** What the page says about each free skill, and how to try it. The first one is the default. */
const GUIDES = [
  {
    name: 'nelcota-contrast',
    request: 'free.contrastTry',
  },
  {
    name: 'nelcota-inkline',
    request: 'free.inklineTry',
  },
] as const satisfies readonly FreeGuide[]

/** The free skills the page can show, each with its name and its guide. */
export const listFreeSkills = (
  skills: readonly { name: string; title: string; result: string; isFree: boolean }[],
) => {
  return skills.flatMap((skill) => {
    const guide = GUIDES.find(({ name }) => name === skill.name)

    if (guide === undefined || !skill.isFree) return []

    return [{ ...guide, title: skill.title, result: skill.result }]
  })
}

/** What to paste in the terminal, or in the conversation with the assistant. */
export const installText = (name: string, isRequest: boolean) => {
  const command = installCommand(name)

  if (!isRequest) return command

  return t('free.assistantRequest', { command })
}

const SKILL_OPTION = /--skill \S+/

/** The text around its `--skill` option, which must not break across two lines. */
export const splitAtSkill = (text: string) => {
  const option = SKILL_OPTION.exec(text)?.[0] ?? ''
  const start = option === '' ? text.length : text.indexOf(option)

  return { start: text.slice(0, start), option, end: text.slice(start + option.length) }
}
