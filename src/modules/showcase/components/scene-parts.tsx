import type { ReactNode } from 'react'

/*
 * The pieces the scenes are drawn with. A scene has two states: the miss, and the same thing after
 * the skill, once the stage around it (`group/scene`) carries data-fixed. Every change is a CSS
 * transition between them, so the visitor may flip it halfway.
 */

type SwapProps = {
  before: ReactNode
  after: ReactNode
  className?: string
}

/** Both versions of a detail in the same spot, so nothing around it moves when they trade places. */
export const Swap = ({ before, after, className = '' }: SwapProps) => {
  return (
    <span className={`grid *:col-start-1 *:row-start-1 ${className}`}>
      <span className="transition-[opacity,filter] duration-300 ease-out group-data-fixed/scene:opacity-0 group-data-fixed/scene:blur-xs">
        {before}
      </span>

      <span className="opacity-0 blur-xs transition-[opacity,filter] duration-300 ease-out group-data-fixed/scene:opacity-100 group-data-fixed/scene:blur-none">
        {after}
      </span>
    </span>
  )
}

type PartProps = {
  children: ReactNode
  className?: string
}

/** The screen the scene happens on. */
export const SceneWindow = ({ children, className = 'p-5' }: PartProps) => {
  return (
    <div
      className={`w-full max-w-108 rounded-window border border-border-strong bg-surface text-label text-text-soft shadow-window ${className}`}
    >
      {children}
    </div>
  )
}

/** A line around what the skill caught: pink while it is wrong, mint once it is right. */
export const MARK =
  'outline-2 outline-offset-2 outline-error transition-[outline-color] duration-300 ease-out group-data-fixed/scene:outline-mint'

/** The little label the audits hang on what they measure. */
export const SceneTag = ({ children, className = '' }: PartProps) => {
  return (
    <span
      className={`rounded-row bg-error px-2 py-0.5 text-center font-mono text-note font-medium whitespace-nowrap text-on-primary transition-colors duration-300 ease-out group-data-fixed/scene:bg-mint ${className}`}
    >
      {children}
    </span>
  )
}
