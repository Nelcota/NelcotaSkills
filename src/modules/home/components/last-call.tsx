import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import { HomeTitle } from './home-title'
import { TitleObject } from './title-object'

/** The end of the page: the free way in. */
export const LastCall = () => {
  return (
    <section
      aria-labelledby="last-title"
      className="page pb-24 text-center lg:pb-36"
    >
      <HomeTitle
        id="last-title"
        isSliced
        className="home-title-large"
      >
        {t('home.lastStart')} <TitleObject kind="down" /> {t('home.lastEnd')}
      </HomeTitle>

      <p className="mt-5 mb-8 text-lead text-muted">{t('home.lastCallText')}</p>

      <Link
        to="/gratis"
        className="button px-8 button-light"
      >
        {t('home.installFree')}
      </Link>
    </section>
  )
}
