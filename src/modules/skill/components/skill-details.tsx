import { formatSize } from '#shared/format'
import { TrustedHtml } from '#shared/html'
import { t } from '#shared/i18n'
import { Icon, NotchHeading } from '#shared/ui'

import { listFolder, skillTotals } from '../skill.service'
import type { FolderEntry, SkillDetail } from '../skill.types'

type SkillDetailsProps = {
  skill: SkillDetail
  hasShowcase: boolean
}

type EntryProps = {
  entry: FolderEntry
}

const countFiles = (count: number) => {
  if (count === 1) return t('skill.folderOneFile')

  return t('skill.folderFiles', { count })
}

/** One line of the folder. SKILL.md, the file the agent reads first, is in mint. */
const Entry = ({ entry }: EntryProps) => {
  const tone = entry.path === 'SKILL.md' ? 'text-mint' : 'text-text-soft'

  return (
    <li className="flex min-h-12 items-center justify-between gap-4 border-t border-line text-label text-text-muted first:border-t-0">
      <span className={`truncate font-mono text-note ${tone}`}>{entry.path}</span>

      <span className="flex shrink-0 gap-4 tabular-nums">
        {entry.count !== null && (
          <span className="max-sm:hidden">{countFiles(entry.count)}</span>
        )}

        <span className="min-w-18 text-right">{formatSize(entry.size)}</span>
      </span>
    </li>
  )
}

/** What the install copies, folder by folder. */
export const SkillDetails = ({ skill, hasShowcase }: SkillDetailsProps) => {
  return (
    <section
      aria-labelledby="details-title"
      className="relative flex min-w-0 flex-col max-lg:mt-16"
    >
      <NotchHeading
        id="details-title"
        title={t('skill.detailsTitle')}
        className="lg:mb-6"
      />

      <div className="flex grow flex-col rounded-card border border-border bg-card px-5.5 py-5 lg:px-10 lg:py-6.5">
        <ul>
          {listFolder(skill.files).map((entry) => (
            <Entry
              key={entry.path}
              entry={entry}
            />
          ))}
        </ul>

        <div className="mt-auto pt-6 text-label text-text-muted">
          <p className="text-text">{skillTotals(skill)}</p>

          {hasShowcase && <p className="mt-1">{t('skill.filesHintShowcase')}</p>}
        </div>
      </div>
    </section>
  )
}

type InstructionsProps = {
  html: string
}

/**
 * The whole SKILL.md behind a native disclosure. It is in the page from the start, folded, so the
 * browser's find-in-page and search engines reach it; the browser handles opening and closing.
 */
export const Instructions = ({ html }: InstructionsProps) => {
  return (
    <details className="group min-w-0 rounded-card border border-border bg-card px-5.5 max-lg:mt-2.5 lg:col-span-2 lg:px-10">
      <summary className="flex min-h-17 list-none items-center justify-between gap-5 text-headline text-text transition-colors hover:text-mint [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">{t('skill.instructionsMore')}</span>

        <span className="hidden group-open:inline">{t('skill.instructionsLess')}</span>

        <Icon
          name="chevron"
          className="size-5 shrink-0 text-text-muted transition-transform duration-200 group-open:rotate-90"
        />
      </summary>

      <TrustedHtml
        html={html}
        className="markdown mx-auto max-w-3xl pt-4 pb-10"
      />
    </details>
  )
}
