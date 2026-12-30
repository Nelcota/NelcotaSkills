import type { ReactNode } from 'react'

import { LitTop } from './lit-top'
import { SiteFooter } from './site-footer'
import { SiteHeader } from './site-header'
import type { MenuSkill } from './skills-menu'

type SitePageProps = {
  children: ReactNode
  /** The skills in the header's menu. */
  skills: readonly MenuSkill[]
  /** The light of the brand behind the header and the promise of the page. */
  isLit?: boolean
  /** What is behind the header and the start of the page, when it is not that light. */
  backdrop?: ReactNode
}

/** An open page of the site: the full header, the content and the footer. */
export const SitePage = ({ children, skills, isLit = false, backdrop }: SitePageProps) => {
  return (
    <div className="relative isolate overflow-x-clip">
      {isLit && <LitTop />}

      {backdrop}

      <SiteHeader skills={skills} />

      <main id="content">{children}</main>

      <SiteFooter />
    </div>
  )
}
