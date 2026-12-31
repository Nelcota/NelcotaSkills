import { t } from '#shared/i18n'
import { Logo } from '#shared/ui'

import type { BuyerFields } from '../checkout.types'

const EMPTY_NUMBER = '0000 0000 0000 0000'

type CardPreviewProps = {
  fields: BuyerFields
}

/** What was typed, then what is still missing, dimmed. */
const Filling = ({ text, mask }: { text: string; mask: string }) => {
  return (
    <>
      {text}

      <span className="text-edge-strong">{mask.slice(text.length)}</span>
    </>
  )
}

/** The card filling in while the person types. The fields say the same, so readers skip it. */
export const CardPreview = ({ fields }: CardPreviewProps) => {
  return (
    <div
      aria-hidden="true"
      className="relative isolate mx-auto flex aspect-[1.586] w-full max-w-88 flex-col justify-between overflow-hidden rounded-panel bg-bg p-6"
    >
      <Logo className="absolute -right-14 -bottom-16 -z-1 size-64 text-panel" />

      <span className="h-8 w-11 rounded-check bg-edge-strong" />

      <p className="text-subheading font-normal whitespace-nowrap tabular-nums sm:text-chapter">
        <Filling
          text={fields.number}
          mask={EMPTY_NUMBER}
        />
      </p>

      <p className="flex items-end justify-between gap-4 text-note">
        <span className="truncate">
          {fields.name === '' ? t('checkout.name') : fields.name}
        </span>

        <span className="shrink-0 tabular-nums">
          <Filling
            text={fields.expiry}
            mask={t('checkout.expiryPlaceholder')}
          />
        </span>
      </p>
    </div>
  )
}
