import { useEffect, useRef } from 'react'

import { t } from '#shared/i18n'
import { isCalm } from '#shared/ui'

import { NameSign as Sign } from './name-sign.canvas'

/** The name of the company across the foot of the page. Only a mouse breaks it: it says nothing new. */
export const NameSign = () => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const sign = useRef<Sign | null>(null)

  useEffect(() => {
    const context = canvas.current?.getContext('2d') ?? null

    if (canvas.current === null || context === null) return

    const made = new Sign(canvas.current, context, isCalm())

    sign.current = made

    return () => made.stop()
  }, [])

  return (
    <>
      <p className="sr-only">{t('app.companyName')}</p>

      <canvas
        ref={canvas}
        aria-hidden="true"
        onPointerUp={(event) => sign.current?.break(event.clientX, event.clientY)}
        className="mt-6 block w-full cursor-pointer touch-pan-y lg:mt-10"
      />
    </>
  )
}
