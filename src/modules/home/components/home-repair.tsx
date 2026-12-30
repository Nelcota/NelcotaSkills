import { useEffect, useRef } from 'react'

import { t } from '#shared/i18n'
import { isCalm } from '#shared/ui'

import { Repair } from '../repair.canvas'
import { HomeTitle } from './home-title'
import { TitleObject } from './title-object'

const SOURCES = {
  wide: { wrong: '/exemplo/ruim.webp', right: '/exemplo/certa.webp' },
  narrow: { wrong: '/exemplo/ruim-celular.webp', right: '/exemplo/certa-celular.webp' },
} as const

/** A page made in a hurry that becomes ours, without its mistakes. A press plays it again. */
export const HomeRepair = () => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const repair = useRef<Repair | null>(null)

  useEffect(() => {
    const context = canvas.current?.getContext('2d') ?? null

    if (canvas.current === null || context === null) return

    const made = new Repair(canvas.current, context, { sources: SOURCES, isStill: isCalm() })

    repair.current = made

    return () => made.stop()
  }, [])

  return (
    <section
      aria-labelledby="repair-title"
      className="page pt-16 text-center lg:pt-24"
    >
      <HomeTitle
        id="repair-title"
        isSliced
      >
        {t('home.repairStart')} <TitleObject kind="clean" /> {t('home.repairEnd')}
      </HomeTitle>

      <button
        type="button"
        aria-label={t('home.repairAgain')}
        onClick={() => repair.current?.again()}
        className="mt-8 block w-full rounded-panel lg:mt-12"
      >
        <canvas
          ref={canvas}
          className="home-repair"
        />
      </button>

      <p className="mt-5 text-note text-muted">{t('home.repairNote')}</p>
    </section>
  )
}
