import { WORKS_WITH } from '#modules/skill'
import { t } from '#shared/i18n'

import { useMarquee } from '../hooks/use-marquee'

const COPIES = [0, 1, 2, 3] as const

/** The assistants the skills work with, passing large and slowly. */
export const WorksWith = () => {
  const track = useMarquee(COPIES.length)

  return (
    <section
      aria-label={t('skill.worksWith')}
      className="py-24 text-center lg:py-36"
    >
      <p className="mb-9 text-muted">{t('skill.worksWith')}</p>

      <div className="overflow-hidden passing-logos">
        <ul
          ref={track}
          className="flex w-max motion-reduce:w-full motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:gap-y-5"
        >
          {COPIES.flatMap((copy) =>
            WORKS_WITH.map(({ name, logo }) => (
              <li
                key={`${String(copy)}-${name}`}
                aria-hidden={copy > 0}
                className={`flex items-center gap-4 pr-12 text-heading whitespace-nowrap md:pr-20 lg:text-title ${copy > 0 ? 'motion-reduce:hidden' : ''}`}
              >
                <img
                  src={logo}
                  alt=""
                  width={44}
                  height={44}
                  className="size-[1.05em]"
                />

                {name}
              </li>
            )),
          )}
        </ul>
      </div>
    </section>
  )
}
