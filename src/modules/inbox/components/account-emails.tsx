import { Link } from '@tanstack/react-router'

import { t } from '#shared/i18n'

import type { EmailProps } from '../inbox.types'
import { EmailFrame } from './email-frame'
import { EmailCode } from './email-objects'
import { EmailActions, EmailGap, EmailNote, EmailText, EmailWithAddress } from './email-parts'

export const ConfirmAccountEmail = ({ mail }: EmailProps) => {
  return (
    <EmailFrame title={t('inbox.confirmTitle')}>
      <EmailWithAddress
        message="inbox.confirmText"
        email={mail.to}
      />

      <EmailCode code={mail.secret ?? ''} />

      <p className="mt-7 -mb-4 text-center text-note text-paper-muted">
        {t('inbox.confirmOr')}
      </p>

      <EmailActions>
        <Link
          to="/link"
          search={{ codigo: mail.secret ?? '' }}
          className="button button-ink"
        >
          {t('inbox.confirmAction')}
        </Link>
      </EmailActions>

      <EmailNote>
        <EmailGap
          message="inbox.confirmNote"
          gap="deadline"
          what="inbox.defineDeadline"
        />
      </EmailNote>
    </EmailFrame>
  )
}

export const AddressChangedEmail = ({ mail }: EmailProps) => {
  return (
    <EmailFrame title={t('inbox.changedTitle')}>
      <EmailWithAddress
        message="inbox.changedText"
        email={mail.reference ?? mail.to}
      />

      <EmailActions>
        <Link
          to="/ajuda"
          className="button button-ink"
        >
          {t('inbox.changedAction')}
        </Link>
      </EmailActions>

      <EmailNote>{t('inbox.changedNote')}</EmailNote>
    </EmailFrame>
  )
}

export const AccountDeletedEmail = () => {
  return (
    <EmailFrame title={t('inbox.deletedTitle')}>
      <EmailText>
        <EmailGap
          message="inbox.deletedText"
          gap="period"
          what="inbox.defineFiscal"
        />
      </EmailText>

      <EmailNote>{t('inbox.freeStay')}</EmailNote>
    </EmailFrame>
  )
}
