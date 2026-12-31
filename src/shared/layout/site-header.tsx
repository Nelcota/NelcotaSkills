import { Link } from '@tanstack/react-router'

import { useSession } from '#shared/backend'
import { t } from '#shared/i18n'

import { BrandLink } from './brand-link'
import { type MenuSkill, SkillsMenu } from './skills-menu'

type SiteHeaderProps = {
  skills: readonly MenuSkill[]
}

const NAV_LINK =
  'flex min-h-11 items-center gap-1.5 text-muted transition-colors hover:text-text'

/** Sign in and subscribe, or the way back to the customer's area. */
const Doors = () => {
  const session = useSession()

  if (session !== null) {
    return (
      <Link
        to="/minhas-skills"
        className="button button-small button-light"
      >
        {t('app.mySkills')}
      </Link>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-x-5">
      <Link
        to="/entrar"
        className={NAV_LINK}
      >
        {t('app.signIn')}
      </Link>

      <Link
        to="/criar-conta"
        className="button button-small button-buy"
      >
        {t('app.subscribe')}
      </Link>
    </div>
  )
}

/** The bar of the open pages. On a phone the links go to a second line. */
export const SiteHeader = ({ skills }: SiteHeaderProps) => {
  return (
    <header className="relative z-10 page flex flex-wrap items-center justify-between py-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:py-5 print:hidden">
      <BrandLink />

      <nav
        aria-label={t('app.mainNavigation')}
        className="flex flex-wrap justify-between gap-x-8 max-lg:order-last max-lg:w-full"
      >
        <SkillsMenu
          skills={skills}
          className={NAV_LINK}
        />

        <Link
          to="/"
          hash="preco"
          className={NAV_LINK}
        >
          {t('app.prices')}
        </Link>

        <Link
          to="/"
          hash="duvidas"
          className={NAV_LINK}
        >
          {t('app.questions')}
        </Link>
      </nav>

      <div className="ml-auto justify-self-end">
        <Doors />
      </div>
    </header>
  )
}
