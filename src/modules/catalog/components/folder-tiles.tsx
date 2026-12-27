import type { ReactNode } from 'react'

import { t } from '#shared/i18n'

type TileProps = {
  title: string
  hint: ReactNode
  /** The sheet that runs off the foot of the tile. */
  children: ReactNode
}

const Tile = ({ title, hint, children }: TileProps) => {
  return (
    <article className="flex flex-col gap-4.5 overflow-hidden rounded-card border border-border bg-card px-6 pt-6.5 max-md:h-75 md:px-7.5 md:pt-8">
      <div>
        <h2 className="text-subtitle text-text">{title}</h2>

        <p className="text-label text-text-muted">{hint}</p>
      </div>

      {children}
    </article>
  )
}

const SHEET = 'min-h-0 grow overflow-hidden rounded-t-row px-5.5 py-6 font-mono text-note'

/** The instructions, as the sheet of paper the assistant reads. */
export const InstructionsTile = () => {
  return (
    <Tile
      title={t('catalog.folderInstructions')}
      hint={t('catalog.folderInstructionsHint')}
    >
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
    </Tile>
  )
}

const DependenciesHint = () => {
  return (
    <>
      <span className="font-medium text-text">{0}</span> {t('catalog.folderDependencies')}
    </>
  )
}

/** The tools that measure, as the report of a real audit before and after the fix. */
export const ScriptsTile = () => {
  return (
    <Tile
      title={t('catalog.folderScripts')}
      hint={<DependenciesHint />}
    >
      <div
        aria-hidden="true"
        className={`${SHEET} border border-b-0 border-border-strong bg-surface text-text-muted`}
      >
        <p>
          <span className="text-mint">{t('preview.shellPrompt')}</span>{' '}
          {t('preview.auditBefore')}
        </p>

        <p className="mt-3">
          <span className="text-error">{t('preview.foundBefore')}</span>
          {t('preview.restBefore')}
        </p>

        <p className="whitespace-pre">{t('preview.rowOne')}</p>

        <p className="whitespace-pre">{t('preview.rowTwo')}</p>

        <p className="whitespace-pre">{t('preview.rowThree')}</p>

        <p className="mt-3">
          <span className="text-mint">{t('preview.shellPrompt')}</span>{' '}
          {t('preview.auditAfter')}
        </p>

        <p className="mt-3">
          <span className="text-mint">{t('preview.foundAfter')}</span>
          {t('preview.restAfter')}
        </p>
      </div>
    </Tile>
  )
}
