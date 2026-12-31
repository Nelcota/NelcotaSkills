import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { Notice } from '#shared/ui'

type LinkFailureProps = {
  error: string | null
}

/** Why a link could not be sent: three went out already, or the network failed. */
export const LinkFailure = ({ error }: LinkFailureProps) => {
  if (error === 'too-many') {
    return <Notice title={t('account.threeLinks')}>{t('account.checkSpam')}</Notice>
  }

  return (
    <FailureNotice
      error={error}
      title={t('account.linkUnavailable')}
    />
  )
}
