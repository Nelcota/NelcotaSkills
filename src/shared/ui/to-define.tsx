import { t, type TranslationKey } from '#shared/i18n'

type ToDefineProps = {
  what: TranslationKey
  /** On the light paper of receipts and e-mails. */
  isPaper?: boolean
}

/** A gap the company still has to fill, marked so nobody ships it by mistake. */
export const ToDefine = ({ what, isPaper = false }: ToDefineProps) => {
  return (
    <span className={`to-define ${isPaper ? 'text-ink' : 'text-info'}`}>
      {t('ui.toDefine', { what: t(what) })}
    </span>
  )
}
