import { useState } from 'react'

import { t } from '#shared/i18n'
import { Icon, useCopy } from '#shared/ui'

/** Opens the phone's own share sheet. False when there is none, or when it failed. */
const share = async () => {
  if (!('share' in navigator)) return false

  return (
    navigator
      .share({ title: t('free.title'), url: globalThis.location.href })
      .then(() => true)
      // Closing the sheet is a choice, not a failure.
      .catch((error: unknown) => error instanceof DOMException && error.name === 'AbortError')
  )
}

/** Only on a phone: skills are installed on a computer, so the page goes there. */
export const SendToComputer = () => {
  const { copy } = useCopy()
  const [result, setResult] = useState<'copied' | 'refused' | null>(null)

  const send = async () => {
    if (await share()) return

    const isCopied = await copy(globalThis.location.href)

    setResult(isCopied ? 'copied' : 'refused')
  }

  if (result === 'copied') {
    return (
      <output className="my-3 flex animate-enter gap-3 rounded-box bg-raised px-4.5 py-3.5 md:hidden">
        <Icon
          name="check"
          className="mt-0.5 size-5 shrink-0"
        />

        {t('free.linkCopied')}
      </output>
    )
  }

  return (
    <div className="py-3 md:hidden">
      <button
        type="button"
        onClick={() => void send()}
        className="button w-full button-light"
      >
        {t('free.send')}
      </button>

      {result === 'refused' && (
        <output className="mt-3 block text-note">
          <b className="font-semibold">{t('free.refusedTitle')}</b>

          <span className="block wrap-anywhere text-muted select-all">
            {globalThis.location.href}
          </span>
        </output>
      )}
    </div>
  )
}
