import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import type { LegalBlock as Block, LegalBox } from '../legal.types'
import { LegalSentence } from './legal-sentence'
import { LegalTable } from './legal-table'
import { SevenDays } from './seven-days'

type BoxProps = {
  box: LegalBox
}

const Box = ({ box }: BoxProps) => {
  return (
    <div className="tile mt-3 flex flex-col gap-5 p-6 text-info tile-warm md:flex-row md:items-center md:justify-between md:gap-8 md:p-7">
      <p>
        <b className="block text-lead font-semibold text-text">{t(box.title)}</b>

        {t(box.hint)}
      </p>

      <Link
        to={box.to}
        className="button button-small shrink-0 button-light print:hidden"
      >
        {t(box.action)}
      </Link>
    </div>
  )
}

type LegalBlockProps = {
  block: Block
}

/** A paragraph, a list, a table or a box with a way to act. */
export const LegalBlock = ({ block }: LegalBlockProps) => {
  if (block.kind === 'days') return <SevenDays />

  if (block.kind === 'box') return <Box box={block} />

  if (block.kind === 'table') return <LegalTable table={block} />

  if (block.kind === 'paragraph') {
    return (
      <p>
        <LegalSentence sentence={block} />
      </p>
    )
  }

  return (
    <ul className="grid list-disc gap-2 pl-5 marker:text-accent">
      {block.items.map((item) => (
        <li key={item.text}>
          <LegalSentence sentence={item} />
        </li>
      ))}
    </ul>
  )
}
