import { Link } from '@tanstack/react-router'
import type { RefCallback } from 'react'

import { installCommand } from '#contract'
import { t } from '#shared/i18n'
import { sectionLink } from '#shared/router'
import { Icon } from '#shared/ui'

import { CopyButton } from './copy-button'

type InviteSectionProps = {
  title: string
  /** The skill the button installs. */
  name: string
  /** Watches the section, for a page that hides something while it is on screen. */
  inviteRef?: RefCallback<HTMLElement>
}

/** The last call to install, over the glow that rises from the foot of the page. */
export const InviteSection = ({ title, name, inviteRef }: InviteSectionProps) => {
  return (
    <section
      ref={inviteRef}
      aria-labelledby="invite-title"
      className="flex flex-col items-center px-gutter pt-30 pb-8 text-center lg:pt-50 lg:pb-20"
    >
      <h2
        id="invite-title"
        className="max-w-3xl text-title text-balance text-text"
      >
        {title}
      </h2>

      <div className="mt-10 flex flex-wrap justify-center gap-x-5 gap-y-3">
        <CopyButton
          command={installCommand(name)}
          hasBrands
        />

        <Link
          {...sectionLink('como-usar')}
          className="button press text-text hover:text-mint"
        >
          {t('catalog.howTo')}

          <Icon
            name="external"
            className="size-4"
          />
        </Link>
      </div>
    </section>
  )
}
