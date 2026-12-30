import { useState } from 'react'

import { maskCardNumber, maskDocument, maskExpiry, maskSecurityCode } from '#shared/form'
import { t } from '#shared/i18n'

import { checkBuyer } from '../checkout.service'
import type { BuyerField, BuyerFields, BuyerProblems, MethodKind } from '../checkout.types'

const EMPTY: BuyerFields = { name: '', document: '', number: '', expiry: '', securityCode: '' }

const MASKS: Record<BuyerField, (text: string) => string> = {
  name: (text) => text,
  document: maskDocument,
  number: maskCardNumber,
  expiry: maskExpiry,
  securityCode: maskSecurityCode,
}

const omitField = (problems: BuyerProblems, field: BuyerField): BuyerProblems => {
  return Object.fromEntries(Object.entries(problems).filter(([key]) => key !== field))
}

/** Who pays and the card, with what is wrong in each field after a try. */
export const useBuyer = (initialName: string) => {
  const [fields, setFields] = useState({ ...EMPTY, name: initialName })
  const [problems, setProblems] = useState<BuyerProblems>({})

  const change = (field: BuyerField) => (text: string) => {
    setFields((current) => ({ ...current, [field]: MASKS[field](text) }))
    setProblems((current) => omitField(current, field))
  }

  const check = (method: MethodKind) => {
    const found = checkBuyer(fields, method, new Date())

    setProblems(found)

    return Object.keys(found).length === 0
  }

  const refuseCard = () => {
    setProblems({
      number: { problem: t('checkout.cardRefused'), fix: t('checkout.cardRefusedFix') },
    })
  }

  return { fields, problems, change, check, refuseCard, clearProblems: () => setProblems({}) }
}

export type Buyer = ReturnType<typeof useBuyer>
