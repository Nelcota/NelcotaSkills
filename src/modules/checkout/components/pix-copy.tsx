import { useState } from 'react'

import { t } from '#shared/i18n'
import { useCopy } from '#shared/ui'

type PixCopyProps = {
  code: string
}

/** The code as text, to paste in the bank's app. On a phone it is the main way to pay. */
export const PixCopy = ({ code }: PixCopyProps) => {
  const { isCopied, copy } = useCopy()
  const [wasCopied, setWasCopied] = useState(false)

  const copyCode = async () => {
    await copy(code)
    setWasCopied(true)
  }

  return (
    <div>
      <label
        htmlFor="pix"
        className="mb-2 block font-semibold"
      >
        {t('checkout.pixCode')}
      </label>

      <div className="flex gap-2.5 max-lg:flex-col">
        <input
          id="pix"
          readOnly
          value={code}
          onFocus={(event) => event.target.select()}
          className="min-h-13 w-full min-w-0 rounded-box border border-field-edge well px-4 font-mono text-note text-ellipsis"
        />

        <button
          type="button"
          onClick={() => void copyCode()}
          className="button shrink-0 button-buy lg:min-w-36"
        >
          {t(isCopied ? 'ui.copied' : 'checkout.pixCopy')}
        </button>
      </div>

      <output className="mt-2 block text-note text-muted empty:hidden">
        {wasCopied && t('checkout.pixCopied')}
      </output>
    </div>
  )
}
