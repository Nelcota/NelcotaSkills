import { installCommand } from '#contract'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import type { InstallStory, SkillSummary } from '../catalog.types'

type PickArtProps = {
  skills: readonly SkillSummary[]
  picked: string
}

/** The picked skill comes second, after one other and before the next ones. */
const PICKED_POSITION = 1

const PICK_ROWS = 4

/** A piece of the catalog with one skill picked. */
export const PickArt = ({ skills, picked }: PickArtProps) => {
  const others = skills.filter((skill) => skill.name !== picked).slice(0, PICK_ROWS - 1)
  const chosen = skills.filter((skill) => skill.name === picked)
  const rows = others.toSpliced(PICKED_POSITION, 0, ...chosen)

  return (
    <ul className="flex flex-col gap-3 px-6.5 pt-2 lg:px-10 lg:pt-7">
      {rows.map(({ name, icon }) => (
        <li
          key={name}
          data-picked={name === picked || undefined}
          className="flex h-15.5 items-center gap-3.5 rounded-window border border-border bg-surface px-4.5 font-mono text-label text-text-muted data-picked:border-mint-edge data-picked:bg-mint-tint data-picked:text-mint"
        >
          <Icon
            name={icon ?? 'folder'}
            className="size-5 shrink-0"
          />

          <span className="grow truncate">{name}</span>

          {name === picked && (
            <Icon
              name="check"
              className="size-4.5 shrink-0"
            />
          )}
        </li>
      ))}
    </ul>
  )
}

/** The bars behind the command: how tall each is and where it starts, in percent of the art. */
const BARS = [
  [38, 14],
  [20, 32],
  [46, 12],
  [62, 8],
  [30, 26],
  [74, 0],
  [52, 14],
  [26, 27],
  [88, 0],
  [44, 18],
  [66, 4],
  [34, 26],
  [80, 0],
  [48, 11],
  [24, 31],
  [58, 7],
  [40, 23],
  [28, 26],
] as const

type CommandArtProps = {
  name: string
}

/** The command on its way through the terminal. */
export const CommandArt = ({ name }: CommandArtProps) => {
  return (
    <div className="absolute inset-0">
      <div className="flex h-full justify-between px-1">
        {BARS.map(([height, top], index) => (
          <span
            key={`${index + 1}`}
            style={{ height: `${height}%`, marginTop: `${top}%` }}
            className="w-3 rounded-pill bg-linear-to-b from-mint/30 via-mint/75 via-55% to-pink max-lg:nth-[n+13]:hidden"
          />
        ))}
      </div>

      <p className="absolute inset-x-5 bottom-14 rounded-window border border-border-strong bg-surface px-5 py-4.5 font-mono text-note text-text shadow-float lg:inset-x-8">
        <span className="text-mint">{t('install.shellPrompt')}</span>

        {installCommand(name)}
      </p>
    </div>
  )
}

type AskArtProps = {
  story: InstallStory
}

/** An ordinary request, the skill called on its own, and what it changed. */
export const AskArt = ({ story }: AskArtProps) => {
  const { name, prompt, audit } = story

  return (
    <div className="flex flex-col gap-2 px-6 pb-7 lg:px-8">
      {prompt !== null && (
        <p className="mb-3 ml-8 rounded-window rounded-br-row bg-raised px-4.5 py-3.5 text-label text-text">
          <span className="line-clamp-4">{prompt}</span>
        </p>
      )}

      <p className="px-1 font-mono text-note text-mint">{t('howTo.usingSkill', { name })}</p>

      <ul className="flex flex-col gap-2">
        {audit?.rows.slice(0, 5).map((row) => (
          <li
            key={`${row.item}:${row.place}`}
            className="flex h-8 items-center justify-between gap-3 rounded-pill bg-surface px-3.5 font-mono text-note text-text-muted"
          >
            <span className="truncate">{row.place}</span>

            <span className="shrink-0 text-mint">{row.after}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
