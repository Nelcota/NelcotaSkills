import { Link } from '@tanstack/react-router'
import type { RefCallback } from 'react'

import { installCommand } from '#contract'
import { t } from '#shared/i18n'
import { sectionLink } from '#shared/router'

import { CommandLine } from './command-line'
import { CopyButton } from './copy-button'

type InviteSectionProps = {
  title: string
  /** The skill the button installs. */
  name: string
  /** Watches the section, for a page that hides something while it is on screen. */
  inviteRef?: RefCallback<HTMLElement>
}

/** The last call to install, inside a ring of light whose foot goes under the footer. */
export const InviteSection = ({ title, name, inviteRef }: InviteSectionProps) => {
  const command = installCommand(name)

  return (
    <section
      ref={inviteRef}
      aria-labelledby="invite-title"
      className="isolate px-gutter pt-42 md:pt-80"
    >
      <div className="relative flex flex-col items-center text-center">
        <span
          aria-hidden="true"
          className="grain absolute top-1/2 left-1/2 -z-10 size-140 -translate-1/2 halo md:size-225"
        />

        <h2
          id="invite-title"
          className="max-w-[7em] text-display text-balance text-text"
        >
          {title}
        </h2>

        <div className="mt-6.5 mb-5 max-w-full">
          <CommandLine command={command} />
        </div>

        <div className="flex flex-wrap justify-center gap-2 sm:gap-3.5">
          <CopyButton command={command} />

          <Link
            {...sectionLink('como-usar')}
            className="button press button-quiet"
          >
            {t('catalog.howTo')}
          </Link>
        </div>
      </div>
    </section>
  )
}
