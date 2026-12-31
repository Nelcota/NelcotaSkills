import { t } from '#shared/i18n'
import { ToDefine } from '#shared/ui'

import type { Paper, PaperClause } from '../paper.types'

type ClauseProps = {
  clause: PaperClause
}

const Clause = ({ clause }: ClauseProps) => {
  const { title, strong, text, gap } = clause

  return (
    <li className="break-inside-avoid pl-2">
      <h2 className="mb-0.5 font-semibold">{title}</h2>

      <p className="text-paper-muted">
        {strong !== null && <b className="font-semibold text-ink">{`${strong} `}</b>}
        {text}

        {gap !== null && (
          <ToDefine
            what={gap}
            isPaper
          />
        )}
      </p>
    </li>
  )
}

type PaperClausesProps = Pick<Paper, 'acceptance' | 'clauses'>

/** What a contract says, and the record of who accepted it. */
export const PaperClauses = ({ clauses, acceptance }: PaperClausesProps) => {
  if (clauses.length === 0) return null

  return (
    <>
      <ol className="mt-9 flex list-decimal flex-col gap-5.5 pl-5 marker:font-semibold">
        {clauses.map((clause) => (
          <Clause
            key={clause.title}
            clause={clause}
          />
        ))}
      </ol>

      {acceptance !== null && (
        <section className="mt-9 break-inside-avoid border-t border-paper-edge pt-6">
          <h2 className="mb-1.5 font-semibold">{t('paper.acceptanceTitle')}</h2>

          <p className="wrap-anywhere text-paper-muted">{acceptance}</p>
        </section>
      )}
    </>
  )
}
