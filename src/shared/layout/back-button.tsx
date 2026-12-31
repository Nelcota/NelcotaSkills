import { useCanGoBack, useRouter } from '@tanstack/react-router'
import type { MouseEvent } from 'react'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { DoorLink } from './door-link'

type BackButtonProps = {
  /** Where it leads who opened the address directly and has no page to go back to. */
  to: '/assinatura' | '/configuracoes' | '/minhas-skills'
  className?: string
}

type BackStepProps = {
  onBack: () => void
}

const LOOK = 'button button-small button-outline self-start justify-self-start pl-3'

const Label = () => {
  return (
    <>
      <Icon
        name="left"
        className="size-5"
      />

      {t('ui.back')}
    </>
  )
}

/** Back to the page the person came from, with its search and its scroll as they were. */
export const BackButton = ({ to, className = '' }: BackButtonProps) => {
  const canGoBack = useCanGoBack()
  const router = useRouter()

  const goBack = (event: MouseEvent) => {
    if (!canGoBack) return

    event.preventDefault()
    router.history.back()
  }

  return (
    <DoorLink
      to={to}
      onClick={goBack}
      className={`${LOOK} ${className}`}
    >
      <Label />
    </DoorLink>
  )
}

/** Back to the step before, on a page that shows one step at a time. */
export const BackStep = ({ onBack }: BackStepProps) => {
  return (
    <button
      type="button"
      onClick={onBack}
      className={LOOK}
    >
      <Label />
    </button>
  )
}
