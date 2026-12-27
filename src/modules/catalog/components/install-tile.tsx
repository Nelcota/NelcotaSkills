import { Link } from '@tanstack/react-router'

import { installCommand } from '#contract'
import { CommandLine, CopyButton } from '#modules/install'
import { t } from '#shared/i18n'
import { sectionLink } from '#shared/router'

type InstallTileProps = {
  /** The skill whose command it shows, or null with an empty catalog. */
  name: string | null
}

const STEPS = [
  { title: 'howTo.step1Title', body: 'howTo.step1Body' },
  { title: 'howTo.step2Title', body: 'howTo.step2Body' },
  { title: 'howTo.step3Title', body: 'howTo.step3Body' },
] as const

type CommandProps = {
  name: string
}

const Command = ({ name }: CommandProps) => {
  const command = installCommand(name)

  return (
    <>
      <div className="mt-5 mb-4 md:mt-7">
        <CommandLine command={command} />
      </div>

      <div className="flex flex-wrap gap-2 md:gap-3.5">
        <CopyButton command={command} />

        <Link
          {...sectionLink('skills')}
          className="button press button-quiet"
        >
          {t('howTo.pickSkill')}
        </Link>
      </div>
    </>
  )
}

/** The one command to run, and what happens before and after it. */
export const InstallTile = ({ name }: InstallTileProps) => {
  return (
    <section
      id="como-usar"
      aria-labelledby="how-to-title"
      className="relative isolate flex flex-col overflow-hidden rounded-card border border-border bg-bg px-6 py-7 max-md:min-h-165 md:col-span-2 md:row-span-2 md:p-11 md:pb-10"
    >
      <span
        aria-hidden="true"
        className="grain absolute -right-109 -bottom-15 -z-10 size-120 halo md:-right-135 md:-bottom-45 md:size-180"
      />

      <h2
        id="how-to-title"
        className="text-heading text-balance text-text"
      >
        {t('howTo.title')} <span className="text-text-muted">{t('howTo.hint')}</span>
      </h2>

      {name !== null && <Command name={name} />}

      <ol className="mt-auto grid max-w-108 gap-4 pt-8 max-md:max-w-[85%]">
        {STEPS.map(({ title, body }, index) => (
          <li
            key={title}
            className="grid grid-cols-[2.125rem_minmax(0,1fr)]"
          >
            <span
              aria-hidden="true"
              className="text-subtitle leading-none text-mint"
            >
              {index + 1}
            </span>

            <div>
              <h3 className="text-headline text-text">{t(title)}</h3>

              <p className="text-body text-pretty text-text-muted">{t(body)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
