import { Link } from '@tanstack/react-router'
import type { Ref } from 'react'

import { installCommand } from '#contract'
import { CommandLine, CopyButton } from '#modules/install'
import { PreviewMedia, type SkillPreview } from '#modules/showcase'
import { t } from '#shared/i18n'

import type { SkillSummary } from '../catalog.types'

type SkillCardProps = {
  skill: SkillSummary
  /** What its result looks like, or null for a skill without an example. */
  preview: SkillPreview | null
  ref: Ref<HTMLElement>
}

type ActionsProps = {
  name: string
}

const Actions = ({ name }: ActionsProps) => {
  const command = installCommand(name)

  return (
    <div className="grid gap-3.5 max-md:px-2.5 md:max-xl:col-span-2 md:max-xl:px-3 md:max-xl:pb-3">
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

/** The chosen skill: what it delivers, what it cares about, and its command ready to copy. */
export const SkillCard = ({ skill, preview, ref }: SkillCardProps) => {
  const { name, category, tagline, headline, description } = skill
  const kind = [category, tagline].filter((word) => word !== null).join(' · ')

  return (
    <aside
      ref={ref}
      aria-label={t('catalog.detailLabel')}
      className="mt-2.5 scroll-mb-5 rounded-card border border-border bg-card md:mt-3.5"
    >
      <div
        key={name}
        className="grid animate-swap items-center gap-4.5 p-2.5 pb-4.5 md:gap-9 md:p-3.5 md:has-data-preview:grid-cols-[18.75rem_minmax(0,1fr)] md:max-xl:gap-y-5 xl:min-h-63 xl:grid-cols-[minmax(0,1fr)_26.25rem] xl:pr-8 xl:has-data-preview:grid-cols-[25rem_minmax(0,1fr)_26.25rem]"
      >
        {preview !== null && (
          <div
            data-preview
            className="aspect-video overflow-hidden rounded-window bg-bg"
          >
            <PreviewMedia
              view={preview.after}
              alt={t('showcase.afterImage', { title: preview.title })}
            />
          </div>
        )}

        <div className="px-2.5 md:px-0">
          {kind !== '' && <p className="mb-3 text-label text-text-muted">{kind}</p>}

          <h3 className="line-clamp-5 text-subtitle font-medium text-pretty text-text">
            {headline ?? description}
          </h3>
        </div>

        <Actions name={name} />
      </div>
    </aside>
  )
}
