import { t } from '#shared/i18n'

type ForgotButtonProps = {
  onClick: () => void
}

/** On the line of the password's label. */
export const ForgotButton = ({ onClick }: ForgotButtonProps) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-link"
    >
      {t('account.forgotPassword')}
    </button>
  )
}
