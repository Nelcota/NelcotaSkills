import { AlignLeftIcon } from '@solar-icons/react/linear/align-left'
import { AltArrowRightIcon } from '@solar-icons/react/linear/alt-arrow-right'
import { ArrowLeftIcon } from '@solar-icons/react/linear/arrow-left'
import { ArrowRightIcon } from '@solar-icons/react/linear/arrow-right'
import { ArrowRightUpIcon } from '@solar-icons/react/linear/arrow-right-up'
import { BoltIcon } from '@solar-icons/react/linear/bolt'
import { CheckIcon } from '@solar-icons/react/linear/check'
import { CheckCircleIcon } from '@solar-icons/react/linear/check-circle'
import { CloseIcon } from '@solar-icons/react/linear/close'
import { CodeIcon } from '@solar-icons/react/linear/code'
import { ContrastIcon } from '@solar-icons/react/linear/contrast'
import { CopyIcon } from '@solar-icons/react/linear/copy'
import { CursorClickIcon } from '@solar-icons/react/linear/cursor-click'
import { DocumentTextIcon } from '@solar-icons/react/linear/document-text'
import { FolderIcon } from '@solar-icons/react/linear/folder'
import { KeyboardIcon } from '@solar-icons/react/linear/keyboard'
import { ListIcon } from '@solar-icons/react/linear/list'
import { MagnifierIcon } from '@solar-icons/react/linear/magnifier'
import { MaximizeIcon } from '@solar-icons/react/linear/maximize'
import { PanelLeftIcon } from '@solar-icons/react/linear/panel-left'
import { PauseIcon } from '@solar-icons/react/linear/pause'
import { PlayIcon } from '@solar-icons/react/linear/play'
import { RestartIcon } from '@solar-icons/react/linear/restart'
import { TargetIcon } from '@solar-icons/react/linear/target'
import { TextFieldIcon } from '@solar-icons/react/linear/text-field'
import { UndoLeftRoundIcon } from '@solar-icons/react/linear/undo-left-round'
import { WiFiOffIcon } from '@solar-icons/react/linear/wi-fi-off'

import type { SkillIcon } from '#contract'

/** What each icon a skill may name in its pagina.md looks like. */
const SKILL_ICONS = {
  align: AlignLeftIcon,
  back: UndoLeftRoundIcon,
  bolt: BoltIcon,
  check: CheckIcon,
  code: CodeIcon,
  contrast: ContrastIcon,
  document: DocumentTextIcon,
  folder: FolderIcon,
  form: TextFieldIcon,
  keyboard: KeyboardIcon,
  list: ListIcon,
  pointer: CursorClickIcon,
  sidebar: PanelLeftIcon,
  signal: WiFiOffIcon,
  target: TargetIcon,
} as const satisfies Record<SkillIcon, unknown>

/** The Solar Icons (linear style) the site uses, by role. Import one file per icon to keep the build small. */
const ICONS = {
  arrow: ArrowRightIcon,
  ...SKILL_ICONS,
  previous: ArrowLeftIcon,
  external: ArrowRightUpIcon,
  search: MagnifierIcon,
  done: CheckCircleIcon,
  replay: RestartIcon,
  copy: CopyIcon,
  close: CloseIcon,
  zoom: MaximizeIcon,
  pause: PauseIcon,
  play: PlayIcon,
  chevron: AltArrowRightIcon,
} as const

type IconName = keyof typeof ICONS

type IconProps = {
  name: IconName
  className?: string
}

/** A decorative line icon from Solar Icons. Controls carry their own accessible names. */
export const Icon = ({ name, className }: IconProps) => {
  const SolarIcon = ICONS[name]

  return (
    <SolarIcon
      aria-hidden="true"
      focusable="false"
      className={className}
    />
  )
}
