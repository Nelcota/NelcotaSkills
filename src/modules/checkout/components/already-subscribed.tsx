import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Sentence } from '#shared/ui'

type AlreadySubscribedProps = {
  email: string
}

/** Who already subscribes has nothing to buy: the way to what they have. */
export const AlreadySubscribed = ({ email }: AlreadySubscribedProps) => {
  return (
    <div className="mx-auto grid w-full max-w-form gap-4.5 panel px-5 py-6.5 text-center lg:p-8">
      <h1 className="text-block">{t('checkout.subscribedTitle')}</h1>

      <p className="mb-1.5 text-lead text-balance text-muted">
        <Sentence
          text={t('checkout.subscribedText', { email })}
          part={email}
        />
      </p>

      <Link
        to="/assinatura"
        className="button button-light"
      >
        {t('checkout.seeSubscription')}
      </Link>

      <Link
        to="/minhas-skills"
        className="button button-outline"
      >
        {t('checkout.seeSkills')}
      </Link>
    </div>
  )
}
