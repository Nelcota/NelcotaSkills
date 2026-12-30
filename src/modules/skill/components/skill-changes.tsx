import { useState } from 'react'

import type { SkillChange } from '#contract'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { foldChanges } from '../skill.service'
import type { SkillView } from '../skill.types'

type SkillChangesProps = {
  skill: SkillView
}

// Three columns on a computer. A phone gives the name of what changed a line of its own.
const ROW =
  'grid grid-cols-2 items-center gap-x-5 gap-y-0.5 py-3 text-left md:grid-cols-[1.25fr_1fr_1fr]'

type ChangesTableProps = SkillChangesProps & {
  rows: readonly SkillChange[]
}

const ChangesTable = ({ skill, rows }: ChangesTableProps) => {
  return (
    <table className="block animate-settle">
      <thead className="block text-note text-muted">
        <tr className={ROW}>
          <th className="sr-only font-normal md:not-sr-only">
            <span className="sr-only">{t('skill.changedItem')}</span>
          </th>

          <th className="font-normal">{skill.labels.before}</th>

          <th className="font-normal">{skill.labels.after}</th>
        </tr>
      </thead>

      <tbody className="block">
        {rows.map(({ item, before, after }) => (
          <tr
            key={item}
            className={ROW}
          >
            <th
              scope="row"
              className="font-medium max-md:col-span-2"
            >
              {item}
            </th>

            <td className="text-muted">{before}</td>

            <td className="flex items-center gap-2.5">
              <Icon
                name="check"
                className="size-4.5 shrink-0 text-good"
              />

              {after}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** What the skill changed in its example, one thing per row, as it was and as it became. */
export const SkillChanges = ({ skill }: SkillChangesProps) => {
  const [isOpen, setIsOpen] = useState(false)

  const { rows, hiddenCount } = foldChanges(skill.changes, isOpen)
  const hasMore = hiddenCount > 0

  return (
    <section className="page mx-auto mt-12 max-w-task-wide">
      <h2 className="sr-only">{t('skill.changes')}</h2>

      <ChangesTable
        skill={skill}
        rows={rows}
      />

      {hasMore && (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="mt-3 min-h-11 text-info hover:text-text"
        >
          {isOpen ? t('skill.showFewer') : t('skill.showOthers', { count: hiddenCount })}
        </button>
      )}
    </section>
  )
}
