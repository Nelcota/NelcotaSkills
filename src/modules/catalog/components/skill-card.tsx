import { Link } from '@tanstack/react-router'
import type { Ref } from 'react'

import { installCommand } from '#contract'
import { CommandLine, CopyButton } from '#modules/install'
import { FindingStage, PreviewMedia, type SkillPreview } from '#modules/showcase'
import { t } from '#shared/i18n'

import type { SkillSummary } from '../catalog.types'

type StageProps = {
  skill: SkillSummary
  /** What its result looks like, or null for a skill without an example. */
  preview: SkillPreview | null
}

type SkillCardProps = StageProps & {
  ref: Ref<HTMLElement>
}

type ActionsProps = {
  name: string
}

const Actions = ({ name }: ActionsProps) => {
  const command = installCommand(name)

  return (
    <div className="grid gap-3.5">
      <CommandLine command={command} />

      <div className="flex flex-wrap gap-2.5 *:grow">
        <CopyButton command={command} />

        <Link
          to="/skills/$name"
          params={{ name }}
          viewTransition
          className="button press button-quiet"
        >
          {t('catalog.openPage')}
        </Link>
      </div>
    </div>
  )
}

/** What the skill finds, acted out. A skill that names no finding shows its example instead. */
const Stage = ({ skill, preview }: StageProps) => {
  if (skill.finding !== null) return <FindingStage finding={skill.finding} />

  if (preview === null) return null

  return (
    <div className="aspect-video size-full overflow-hidden rounded-window bg-bg">
      <PreviewMedia
        view={preview.after}
        alt={t('showcase.afterImage', { title: preview.title })}
      />
    </div>
  )
}

/** The chosen skill: what it finds, what it delivers, and its command ready to copy. */
export const SkillCard = ({ skill, preview, ref }: SkillCardProps) => {
  const { name, category, tagline, headline, summary, description } = skill
  const kind = [category, tagline].filter((word) => word !== null).join(' · ')

  return (
    <aside
      ref={ref}
      aria-label={t('catalog.detailLabel')}
      // On narrow screens the dock covers the foot of the screen: a focused control stops above it.
      className="rounded-card border border-border bg-card max-xl:[&_:is(a,button)]:scroll-mb-32"
    >
      <div
        key={name}
        className="grid animate-swap grid-cols-[minmax(0,1fr)] gap-5 p-2.5 pb-4.5 md:p-3.5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] xl:gap-3"
      >
        <Stage
          skill={skill}
          preview={preview}
        />

        <div className="flex flex-col justify-between gap-5 px-2.5 md:px-4 md:pb-1 xl:p-7">
          <div>
            {kind !== '' && <p className="mb-3 text-label text-text-muted">{kind}</p>}

            <h3 className="line-clamp-6 text-subtitle font-medium text-pretty text-text max-md:min-h-[4lh]">
              {headline ?? description}
            </h3>

            {summary !== null && (
              <p className="mt-3.5 line-clamp-5 text-label text-pretty text-text-muted max-md:hidden">
                {summary}
              </p>
            )}
          </div>

          <Actions name={name} />
        </div>
      </div>
    </aside>
  )
}
