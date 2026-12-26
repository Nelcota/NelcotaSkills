import type { ReactNode } from 'react'

import { t } from '#shared/i18n'
import { NotchHeading } from '#shared/ui'

type FolderColumnProps = {
  /** How many skills the catalog has. */
  count: number
}

type BookProps = {
  title: string
  hint: string
  count: number
  countLabel: string
  /** The sheet that peeks out of the card. */
  sheet: ReactNode
}

const Book = ({ title, hint, count, countLabel, sheet }: BookProps) => {
  return (
    <article className="relative flex h-75 flex-col overflow-hidden rounded-card border border-border bg-card px-6 py-6.5 lg:h-82.5 lg:px-10 lg:py-9">
      <h3 className="text-headline text-text">{title}</h3>

      <p className="max-w-32 text-body text-text-muted sm:max-w-55">{hint}</p>

      <p className="mt-auto max-w-32 text-body text-text-muted sm:max-w-55">
        <span className="font-medium text-text">{count}</span> {countLabel}
      </p>

      {sheet}
    </article>
  )
}

const SHEET =
  'absolute top-6.5 right-5 bottom-0 w-42.5 overflow-hidden rounded-t-row px-4 py-4.5 font-mono text-note sm:right-10 sm:w-67 sm:px-5.5 sm:py-6 lg:top-9'

const InstructionsSheet = () => {
  return (
    <div
      aria-hidden="true"
      className={`${SHEET} bg-paper text-ink`}
    >
      <p className="mb-3 font-sans text-subtitle font-medium text-ink-strong">
        {t('preview.heading')}
      </p>

      <p>
        <span className="text-ink-mint">{t('preview.nameKey')}</span> {t('preview.skillName')}
      </p>

      <p>
        <span className="text-ink-mint">{t('preview.descriptionKey')}</span>{' '}
        {t('preview.description')}
      </p>
    </div>
  )
}

/** The report of a real audit, before and after the fix. */
const ScriptsSheet = () => {
  return (
    <div
      aria-hidden="true"
      className={`${SHEET} border border-b-0 border-border-strong bg-surface text-text-muted`}
    >
      <p>
        <span className="text-mint">{t('preview.shellPrompt')}</span> {t('preview.auditBefore')}
      </p>

      <p className="mt-3">
        <span className="text-error">{t('preview.foundBefore')}</span>
        {t('preview.restBefore')}
      </p>

      <p className="whitespace-pre">{t('preview.rowOne')}</p>

      <p className="whitespace-pre">{t('preview.rowTwo')}</p>

      <p className="whitespace-pre">{t('preview.rowThree')}</p>

      <p className="mt-3">
        <span className="text-mint">{t('preview.shellPrompt')}</span> {t('preview.auditAfter')}
      </p>

      <p className="mt-3">
        <span className="text-mint">{t('preview.foundAfter')}</span>
        {t('preview.restAfter')}
      </p>
    </div>
  )
}

/** What a skill is on disk: the instructions, and the tools that measure. */
export const FolderColumn = ({ count }: FolderColumnProps) => {
  return (
    <div className="relative grid content-start gap-2.5 lg:gap-6">
      <NotchHeading
        id="folder-title"
        title={t('catalog.folderTitle')}
        className="mb-2.5 lg:mb-6"
      />

      <Book
        title={t('catalog.folderInstructions')}
        hint={t('catalog.folderInstructionsHint')}
        count={count}
        countLabel={t('catalog.folderLicense')}
        sheet={<InstructionsSheet />}
      />

      <Book
        title={t('catalog.folderScripts')}
        hint={t('catalog.folderScriptsHint')}
        count={0}
        countLabel={t('catalog.folderDependencies')}
        sheet={<ScriptsSheet />}
      />
    </div>
  )
}
