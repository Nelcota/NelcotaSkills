import type { ReactNode } from 'react'

import { t } from '#shared/i18n'
import { ToDefine } from '#shared/ui'

import { COMPANY_GAPS } from '../paper-file.service'
import type { Paper } from '../paper.types'

type PartyProps = {
  label: string
  name: string
  children: ReactNode
}

const Party = ({ label, name, children }: PartyProps) => {
  return (
    <section>
      <h2 className="mb-1.5 font-medium text-paper-muted">{label}</h2>

      <p className="font-semibold wrap-break-word">{name}</p>

      <div className="wrap-break-word text-paper-muted">{children}</div>
    </section>
  )
}

type PaperPartiesProps = Pick<Paper, 'company' | 'person'>

/** Who receives and who pays. */
export const PaperParties = ({ company, person }: PaperPartiesProps) => {
  const [name = '', ...details] = person.lines

  return (
    <div className="grid gap-5 pt-7 pb-8 md:grid-cols-2 md:gap-8">
      <Party
        label={company}
        name={t('paper.company')}
      >
        {COMPANY_GAPS.map((gap) => (
          <p key={gap}>
            <ToDefine
              what={gap}
              isPaper
            />
          </p>
        ))}
      </Party>

      <Party
        label={person.label}
        name={name}
      >
        {details.map((detail) => (
          <p key={detail}>{detail}</p>
        ))}
      </Party>
    </div>
  )
}
