import { t } from '#shared/i18n'
import { DataList, Logo } from '#shared/ui'

import type { Paper } from '../paper.types'
import { PaperClauses } from './paper-clauses'
import { PaperLines } from './paper-lines'
import { PaperParties } from './paper-parties'

type PaperSheetProps = {
  paper: Paper
}

const PaperHeader = ({ title, id }: Pick<Paper, 'id' | 'title'>) => {
  return (
    <header className="flex justify-between gap-4.5 border-b border-paper-edge pb-5.5 max-md:flex-col md:pb-8">
      <span className="flex items-center gap-2.5 self-start text-lead font-semibold">
        <Logo className="size-6.5" />
        {t('app.name')}
      </span>

      <div className="md:text-right">
        <h2 className="text-chapter">{title}</h2>

        {id !== null && (
          <p className="text-paper-muted tabular-nums">{t('paper.number', { id })}</p>
        )}
      </div>
    </header>
  )
}

/** The white sheet of a receipt or a contract, the only thing that prints. */
export const PaperSheet = ({ paper }: PaperSheetProps) => {
  const { title, id, refund, note, facts } = paper

  return (
    <article className="rounded-panel bg-paper px-6 py-7 text-ink on-paper md:rounded-check md:p-16 print:bg-transparent print:p-0">
      <PaperHeader
        title={title}
        id={id}
      />

      <PaperParties {...paper} />

      {refund !== null && (
        <p className="mb-6 rounded-row border border-paper-field px-4.5 py-3.5 text-paper-muted">
          <b className="font-semibold text-ink">{`${refund.title} `}</b>
          {refund.text}
        </p>
      )}

      <PaperLines {...paper} />

      <DataList
        rows={facts}
        isPaper
      />

      <PaperClauses {...paper} />
      {note !== null && <p className="mt-8 text-note text-paper-muted">{note}</p>}
    </article>
  )
}
