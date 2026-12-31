import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { Notice } from '#shared/ui'

import { type SendMessage, useSendAgain } from '../hooks/use-send-again'

type SendAgainProps = {
  onSend: SendMessage
  /** What to say once the last message went out. */
  limitTitle: string
  unavailableTitle: string
  onChangeEmail: () => void
}

const labelOf = (left: number, wasSent: boolean) => {
  if (left <= 0) return t('account.sendAgain')

  return t(wasSent ? 'account.sentAgainIn' : 'account.sendAgainIn', { seconds: left })
}

/** "Não chegou?": sends the message again, or goes back to change the address. */
export const SendAgain = (props: SendAgainProps) => {
  const { left, error, isWaiting, wasSent, isOver, send } = useSendAgain(props.onSend)

  return (
    <>
      {isOver && <Notice title={props.limitTitle}>{t('account.checkSpam')}</Notice>}

      {!isOver && (
        <p className="text-center text-muted">
          {t('account.notArrived')}{' '}
          <button
            type="button"
            aria-disabled={isWaiting}
            onClick={() => void send()}
            className="text-text tabular-nums not-aria-disabled:text-link"
          >
            {labelOf(left, wasSent)}
          </button>
          <output className="sr-only">{wasSent && t('account.sent')}</output>
        </p>
      )}

      <FailureNotice
        error={error}
        title={props.unavailableTitle}
      />

      <p className="text-center text-muted">
        {t('account.wrongEmail')}{' '}
        <button
          type="button"
          onClick={props.onChangeEmail}
          className="text-text text-link"
        >
          {t('account.changeEmail')}
        </button>
      </p>
    </>
  )
}
