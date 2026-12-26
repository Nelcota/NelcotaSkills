import { Link } from '@tanstack/react-router'

import { installCommand } from '#contract'
import { CopyButton, InstallCommand } from '#modules/install'
import { formatSize } from '#shared/format'
import { t } from '#shared/i18n'

import type { SkillSummary } from '../catalog.types'

type SkillPanelProps = {
  skill: SkillSummary
}

const describe = ({ category, fileCount, size }: SkillSummary) => {
  const total = { count: fileCount, size: formatSize(size) }
  const files = t(fileCount === 1 ? 'skill.totalOne' : 'skill.total', total)

  if (category === null) return files

  return `${category} · ${files}`
}

/** The skill under the pointer or the focus: what it does, and its command ready to copy. */
export const SkillPanel = ({ skill }: SkillPanelProps) => {
  const command = installCommand(skill.name)

  return (
    <aside
      aria-label={t('catalog.detailLabel')}
      className="absolute inset-y-9 right-9 flex w-96 flex-col rounded-window border border-border bg-surface p-7.5 max-xl:hidden"
    >
      <div
        key={skill.name}
        className="animate-swap"
      >
        <p className="font-mono text-label text-mint">{skill.name}</p>

        <h3 className="mt-4 text-subtitle font-medium text-balance text-text">
          {skill.headline ?? skill.name}
        </h3>

        <p className="mt-3 line-clamp-6 text-body text-text-muted">
          {skill.summary ?? skill.description}
        </p>
      </div>

      <div className="mt-auto flex flex-col gap-3 pt-6">
        <p className="font-mono text-note text-text-muted">{describe(skill)}</p>

        <InstallCommand command={command} />

        <CopyButton command={command} />

        <Link
          to="/skills/$name"
          params={{ name: skill.name }}
          className="button press button-quiet"
        >
          {t('catalog.openPage')}
        </Link>
      </div>
    </aside>
  )
}
