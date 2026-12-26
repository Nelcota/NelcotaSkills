import type { AuditRow, SkillAudit } from '#contract'
import { t } from '#shared/i18n'
import { Icon, PanelBackdrop } from '#shared/ui'

import type { SkillDetail } from '../skill.types'

type SkillProofProps = {
  skill: SkillDetail
}

type AuditProps = {
  name: string
  audit: SkillAudit
}

const Counts = ({ audit }: Pick<AuditProps, 'audit'>) => {
  if (audit.count === null) return null

  const { before, after, label } = audit.count

  return (
    <div className="mb-8 flex gap-11 text-body text-text-muted">
      <p>
        <span className="block text-count text-error">{before}</span>

        {t('skill.countBefore', { label })}
      </p>

      <p>
        <span className="block text-count text-mint">{after}</span>

        {t('skill.countAfter')}
      </p>
    </div>
  )
}

type RowProps = {
  row: AuditRow
}

/** The result without the skill, then with it; only one when nothing was wrong. */
const Result = ({ row }: RowProps) => {
  if (row.before === row.after) return row.after

  return (
    <>
      <span className="text-error">{row.before}</span>

      <Icon
        name="arrow"
        className="mx-1.5 inline size-3.5 text-text-muted"
      />

      <span className="text-mint">{row.after}</span>
    </>
  )
}

/** What a real run found, each line with its result without and with the skill. */
const Audit = ({ name, audit }: AuditProps) => {
  return (
    <div className="relative">
      <Counts audit={audit} />

      <table className="w-full table-fixed border-collapse text-label text-text-soft">
        <caption className="sr-only">{t('showcase.auditOf', { name })}</caption>

        <thead className="text-left text-text-muted">
          <tr>
            <th className="w-[26%] pb-3 font-normal">{audit.columns.item}</th>

            <th className="pb-3 font-normal">{audit.columns.place}</th>

            <th className="w-36 pb-3 text-right font-normal">{audit.columns.result}</th>
          </tr>
        </thead>

        <tbody>
          {audit.rows.map((row) => (
            <tr
              key={`${row.item}:${row.place}`}
              className="border-t border-line"
            >
              <td className="h-12.5 truncate pr-3 font-mono text-note">{row.item}</td>

              <td className="truncate pr-3">{row.place}</td>

              <td className="text-right whitespace-nowrap">
                <Result row={row} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Without numbers to show, the skill's icon in a lit sphere. */
const Emblem = ({ skill }: SkillProofProps) => {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto grid aspect-square w-105 place-items-center"
    >
      <span className="grain absolute inset-0 halo" />

      <Icon
        name={skill.icon ?? 'folder'}
        className="size-26 text-text"
      />
    </div>
  )
}

/** The right half of the top of the page, on screens wide enough for two. */
export const SkillProof = ({ skill }: SkillProofProps) => {
  return (
    <div className="max-xl:hidden">
      <PanelBackdrop />

      {skill.audit !== null && (
        <Audit
          name={skill.name}
          audit={skill.audit}
        />
      )}

      {skill.audit === null && <Emblem skill={skill} />}
    </div>
  )
}
