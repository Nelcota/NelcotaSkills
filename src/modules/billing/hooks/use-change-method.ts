import { useState, type SubmitEvent } from 'react'

import { backend, type CardData, type PaymentMethod, useAction } from '#shared/backend'
import { focusFirstError } from '#shared/form'
import { t } from '#shared/i18n'

import { type CardProblems, checkCard, EMPTY_CARD, isGoodCard } from '../card.service'

const NO_PROBLEMS: CardProblems = { number: null, expiry: null, securityCode: null }

/** The form that changes how the subscription is paid. It starts on the way not in use. */
export const useChangeMethod = (current: PaymentMethod, onDone: () => void) => {
  const [kind, setKind] = useState<'card' | 'pix'>(current.kind === 'pix' ? 'card' : 'pix')
  const [card, setCard] = useState(EMPTY_CARD)
  const [problems, setProblems] = useState(NO_PROBLEMS)
  const { isBusy, error, run, clearError } = useAction<'refused'>()

  const refuse = (form: HTMLFormElement, found: CardProblems) => {
    setProblems(found)
    focusFirstError(form)
  }

  const saveCard = async (form: HTMLFormElement) => {
    const found = checkCard(card, new Date())

    if (!isGoodCard(found)) {
      refuse(form, found)

      return
    }

    const outcome = await run(() => backend.billing.payWithCardFromNowOn(card))

    if (outcome.ok) {
      onDone()

      return
    }

    if (outcome.error !== 'refused') return

    const problem = { problem: t('billing.refused'), fix: t('billing.refusedFix') }

    refuse(form, { ...NO_PROBLEMS, number: problem })
  }

  const switchToPix = async () => {
    const outcome = await run(backend.billing.payWithPixFromNowOn)

    if (outcome.ok) onDone()
  }

  return {
    kind,
    card,
    problems,
    isBusy,
    error,
    choose: (value: 'card' | 'pix') => {
      setKind(value)
      setProblems(NO_PROBLEMS)
      clearError()
    },
    change: (field: keyof CardData, value: string) => {
      setCard((typed) => ({ ...typed, [field]: value }))
      setProblems((found) => ({ ...found, [field]: null }))
    },
    submit: async (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault()

      if (isBusy) return

      await (kind === 'card' ? saveCard(event.currentTarget) : switchToPix())
    },
  }
}
