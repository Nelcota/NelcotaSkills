import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { AccountPage, AppBar, BackButton } from '#shared/layout'

import { AccessSection } from './access-section'
import { MailSection } from './mail-section'
import { OpenPlaces } from './open-places'
import { ProfileSection } from './profile-section'
import { SettingsSection } from './settings-section'
import { SkillsSection } from './skills-section'
import { ThemeSection } from './theme-section'

/** What is kept about the person, and the way out. The least asked for, so it comes last. */
const DataSection = () => {
  return (
    <SettingsSection title={t('yourData.title')}>
      <p className="mb-5 text-pretty text-muted">{t('settings.dataText')}</p>

      <Link
        to="/seus-dados"
        className="mt-auto button button-small self-start button-outline"
      >
        {t('settings.seeData')}
      </Link>
    </SettingsSection>
  )
}

/** Two columns that end together: the last block of each one takes what is left. */
const COLUMN = 'flex min-w-0 flex-col gap-3 *:last:flex-1'

/** Everything about the person and how the customer's area treats them, in one page. */
export const SettingsPage = () => {
  return (
    <AccountPage isFull>
      {(session) => (
        <>
          <AppBar
            title={t('app.settings')}
            back={<BackButton to="/minhas-skills" />}
          />

          <div className="grid gap-3 px-gutter pb-12 lg:px-7 xl:grid-cols-3">
            <ProfileSection session={session} />

            <ThemeSection isWide={session.subscription === null} />

            {session.subscription !== null && <SkillsSection devices={session.devices} />}

            <div className={`${COLUMN} xl:col-span-2`}>
              <AccessSection session={session} />

              <OpenPlaces accesses={session.accesses ?? []} />
            </div>

            <div className={COLUMN}>
              <MailSection
                isSubscriber={session.subscription !== null}
                email={session.account.email}
              />

              <DataSection />
            </div>
          </div>
        </>
      )}
    </AccountPage>
  )
}
