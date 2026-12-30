import type { ReactNode } from 'react'

import { t } from '#shared/i18n'

type SwapProps = {
  right: string
  wrong: string
  className?: string
}

/** Two texts in one place: the right one, and the wrong one while the scene is broken. */
const Swap = ({ right, wrong, className = '' }: SwapProps) => {
  return (
    <span className={`scene-swap ${className}`}>
      <span className="scene-right">{right}</span>
      <span className="scene-wrong">{wrong}</span>
    </span>
  )
}

const Contrast = () => {
  return (
    <span className="scene-faded">
      <span className="scene-note">{t('scene.monthTotal')}</span>
      <span className="scene-large">{t('scene.monthValue')}</span>
    </span>
  )
}

const Row = () => {
  return (
    <span className="scene-row">
      <i />
      <i />
      <i />
    </span>
  )
}

const Menu = () => {
  return (
    <span className="scene-menu">
      <span>{t('scene.menuHome')}</span>
      <span>{t('scene.menuVideos')}</span>
      <span>{t('scene.menuCuts')}</span>
      <span>{t('scene.menuProjects')}</span>
    </span>
  )
}

const Back = () => {
  return (
    <span className="scene-back">
      <svg viewBox="0 0 20 20">
        <path d="M16 10H4M9 5l-5 5 5 5" />
      </svg>

      <Swap
        right={t('scene.filterKept')}
        wrong={t('scene.filterLost')}
        className="scene-chip"
      />
    </span>
  )
}

const Actions = () => {
  return (
    <span className="scene-actions">
      <span>{t('scene.create')}</span>
      <span>{t('scene.rename')}</span>
      <span>{t('scene.delete')}</span>
    </span>
  )
}

const Keys = () => {
  return (
    <span className="scene-keys">
      <kbd>{t('scene.tab')}</kbd>
      <b>{t('scene.save')}</b>
    </span>
  )
}

const Field = () => {
  return (
    <span className="scene-field">
      <span className="scene-note">{t('scene.email')}</span>
      <b>{t('scene.emailValue')}</b>
    </span>
  )
}

const Person = () => {
  return (
    <span className="scene-person">
      <i />

      <Swap
        right={t('scene.longName')}
        wrong={t('scene.longName')}
      />
    </span>
  )
}

const Speed = () => {
  return (
    <span>
      <span className="scene-note">{t('scene.wait')}</span>

      <Swap
        right={t('scene.waitShort')}
        wrong={t('scene.waitLong')}
        className="scene-large"
      />
    </span>
  )
}

const Lines = () => {
  return (
    <span className="scene-lines">
      <i className="w-4/5" />
      <i className="scene-extra w-19/20" />
      <i className="scene-extra w-3/5" />
      <i className="w-full" />
      <i className="scene-extra w-7/10" />
      <i className="scene-extra w-7/8" />
      <i className="w-1/2" />
    </span>
  )
}

const Times = () => {
  return (
    <span className="scene-times">
      <span>{t('scene.timesNew')}</span>
      <span>{t('scene.timesNew')}</span>
      <span>{t('scene.timesNew')}</span>

      <Swap
        right={t('scene.timesNew')}
        wrong={t('scene.timesOld')}
      />

      <Swap
        right={t('scene.timesNew')}
        wrong={t('scene.timesOld')}
      />
    </span>
  )
}

const Types = () => {
  return (
    <span className="scene-types">
      <span>{t('scene.typeField')}</span>

      <Swap
        right={t('scene.typeRight')}
        wrong={t('scene.typeWrong')}
      />
    </span>
  )
}

/** What each skill cares for, drawn once, and the mistake it puts right in a few words. */
export const SCENES = {
  'nelcota-contrast': { drawing: <Contrast />, mistake: 'scene.contrast' },
  'nelcota-inkline': { drawing: <Row />, mistake: 'scene.inkline' },
  'nelcota-sidebar': { drawing: <Menu />, mistake: 'scene.sidebar' },
  'nelcota-back': { drawing: <Back />, mistake: 'scene.back' },
  'nelcota-complete': { drawing: <Actions />, mistake: 'scene.complete' },
  'nelcota-focus': { drawing: <Keys />, mistake: 'scene.focus' },
  'nelcota-forms': { drawing: <Field />, mistake: 'scene.forms' },
  'nelcota-chaos': { drawing: <Person />, mistake: 'scene.chaos' },
  'nelcota-lists': { drawing: <Speed />, mistake: 'scene.lists' },
  'nelcota-docs-first': { drawing: <Lines />, mistake: 'scene.docsFirst' },
  'nelcota-rigor': { drawing: <Times />, mistake: 'scene.rigor' },
  'nelcota-types': { drawing: <Types />, mistake: 'scene.types' },
} as const satisfies Record<string, { drawing: ReactNode; mistake: string }>

export type SceneName = keyof typeof SCENES

export const isScene = (name: string): name is SceneName => name in SCENES
