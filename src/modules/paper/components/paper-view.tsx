import { AppBar, BackButton } from '#shared/layout'

import type { Paper } from '../paper.types'
import { PaperAside, type PaperLink } from './paper-aside'
import { PaperSheet } from './paper-sheet'

type PaperViewProps = {
  paper: Paper
  /** What the page is. The sheet has a title of its own. */
  heading: string
  links: readonly PaperLink[]
}

/** One document of the subscription. The browser's own print saves it as a PDF. */
export const PaperView = ({ paper, heading, links }: PaperViewProps) => {
  return (
    <>
      <div className="print:hidden">
        <AppBar
          title={heading}
          back={<BackButton to="/assinatura" />}
        />
      </div>

      <div className="grid gap-3 px-gutter pb-12 lg:px-7 xl:grid-cols-3 print:block print:p-0">
        <div className="min-w-0 xl:col-span-2">
          <PaperSheet paper={paper} />
        </div>

        <PaperAside links={links} />
      </div>
    </>
  )
}
