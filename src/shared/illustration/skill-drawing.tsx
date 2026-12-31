import type { ReactElement } from 'react'

import type { SkillIcon } from '#contract'

import { CodeDrawing, DocumentDrawing, TargetDrawing } from './code'
import { BoltDrawing, ListDrawing } from './extreme'
import { BackDrawing, CheckDrawing, FormDrawing, KeyboardDrawing } from './interaction'
import { Bar, Stroke } from './pieces'
import { AlignDrawing, ContrastDrawing, SidebarDrawing } from './visual'

// A skill with a new icon borrows a near drawing until it is on the site and has its own.
const DRAWINGS: Record<SkillIcon, () => ReactElement> = {
  align: AlignDrawing,
  back: BackDrawing,
  bolt: BoltDrawing,
  check: CheckDrawing,
  code: CodeDrawing,
  contrast: ContrastDrawing,
  document: DocumentDrawing,
  folder: DocumentDrawing,
  form: FormDrawing,
  keyboard: KeyboardDrawing,
  list: ListDrawing,
  pointer: CheckDrawing,
  sidebar: SidebarDrawing,
  signal: BoltDrawing,
  target: TargetDrawing,
}

type SkillDrawingProps = {
  icon: SkillIcon
  className?: string
}

/**
 * What a skill does, drawn as a small screen that fades at its foot. Its lines take the text
 * color, so it works on the dark page and on paper.
 */
export const SkillDrawing = ({ icon, className = '' }: SkillDrawingProps) => {
  const Drawing = DRAWINGS[icon]

  return (
    <svg
      viewBox="0 0 200 146"
      aria-hidden="true"
      focusable="false"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`fading-foot ${className}`}
    >
      <Stroke d="M13 150V24a12 12 0 0 1 12-12h150a12 12 0 0 1 12 12v126M13 40h174" />

      <circle
        cx={28}
        cy={26}
        r={4}
        fill="var(--color-spot)"
      />

      <Bar
        x={40}
        y={23}
        width={46}
      />

      <Drawing />
    </svg>
  )
}
