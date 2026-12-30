import { Link } from '@tanstack/react-router'

import { formatDay } from '#shared/format'
import { t, type TranslationKey } from '#shared/i18n'

import type { EmailProps } from '../inbox.types'
import { EmailFacts } from './email-facts'
import { EmailFrame } from './email-frame'
import { EmailActions, EmailNote, EmailText } from './email-parts'

type Change = NonNullable<EmailProps['mail']['change']>

const CHANGE_TITLES = {
  'google-on': 'inbox.googleOn',
  'google-off': 'inbox.googleOff',
  'two-steps-on': 'inbox.twoStepsOn',
  'two-steps-off': 'inbox.twoStepsOff',
  'new-codes': 'inbox.newCodes',
} as const satisfies Record<Change, TranslationKey>

/** Something that protects the account changed: who did it relaxes, who did not is told at once. */
export const SecurityEmail = ({ mail, session }: EmailProps) => {
  const place = session?.accesses?.find(({ isCurrent }) => isCurrent)?.place

  return (
    <EmailFrame title={t(CHANGE_TITLES[mail.change ?? 'two-steps-on'])}>
      <EmailText>{t('inbox.securityText')}</EmailText>

      <EmailFacts
        rows={[
          { label: t('inbox.when'), value: formatDay(mail.sentOn) },
          ...(place === undefined ? [] : [{ label: t('inbox.where'), value: place }]),
          { label: t('inbox.account'), value: mail.to },
        ]}
      />

      <EmailActions>
        <Link
          to="/ajuda"
          className="button button-ink"
        >
          {t('inbox.changedAction')}
        </Link>
      </EmailActions>

      <EmailNote>{t('inbox.securityNote')}</EmailNote>
    </EmailFrame>
  )
}

/** What changed in a skill. Only for who asked for the news, and it says how to stop them. */
export const SkillNewsEmail = ({ mail }: EmailProps) => {
  const { news } = mail

  if (news === null) return <EmailFrame title={t('inbox.newsTitle')} />

  return (
    <EmailFrame
      title={news.skill}
      hasWayOut
    >
      <p className="text-note font-semibold text-paper-accent">{t('inbox.newsTitle')}</p>

      <p className="mt-2 text-subheading text-pretty">{news.title}</p>

      <div className="mt-2">
        <EmailText>{news.text}</EmailText>
      </div>

      <EmailActions>
        <Link
          to="/minhas-skills"
          search={{ skill: news.name }}
          className="button button-ink"
        >
          {t('inbox.newsAction')}
        </Link>
      </EmailActions>

      <EmailNote>{t('inbox.newsNote')}</EmailNote>
    </EmailFrame>
  )
}
