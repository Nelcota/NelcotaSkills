import { AddIcon } from '@solar-icons/react/linear/add'
import { AlignLeftIcon } from '@solar-icons/react/linear/align-left'
import { AltArrowDownIcon } from '@solar-icons/react/linear/alt-arrow-down'
import { AltArrowLeftIcon } from '@solar-icons/react/linear/alt-arrow-left'
import { AltArrowRightIcon } from '@solar-icons/react/linear/alt-arrow-right'
import { AltArrowUpIcon } from '@solar-icons/react/linear/alt-arrow-up'
import { ArrowLeftIcon } from '@solar-icons/react/linear/arrow-left'
import { ArrowRightIcon } from '@solar-icons/react/linear/arrow-right'
import { ArrowRightUpIcon } from '@solar-icons/react/linear/arrow-right-up'
import { BellIcon } from '@solar-icons/react/linear/bell'
import { BillListIcon } from '@solar-icons/react/linear/bill-list'
import { BoltIcon } from '@solar-icons/react/linear/bolt'
import { CalendarIcon } from '@solar-icons/react/linear/calendar'
import { CameraIcon } from '@solar-icons/react/linear/camera'
import { CardIcon } from '@solar-icons/react/linear/card'
import { ChatSquareLineIcon } from '@solar-icons/react/linear/chat-square-line'
import { CheckIcon } from '@solar-icons/react/linear/check'
import { CheckCircleIcon } from '@solar-icons/react/linear/check-circle'
import { CheckSquareIcon } from '@solar-icons/react/linear/check-square'
import { ClockCircleIcon } from '@solar-icons/react/linear/clock-circle'
import { CloseIcon } from '@solar-icons/react/linear/close'
import { CodeIcon } from '@solar-icons/react/linear/code'
import { ContrastIcon } from '@solar-icons/react/linear/contrast'
import { CopyIcon } from '@solar-icons/react/linear/copy'
import { CursorClickIcon } from '@solar-icons/react/linear/cursor-click'
import { DangerCircleIcon } from '@solar-icons/react/linear/danger-circle'
import { DocumentTextIcon } from '@solar-icons/react/linear/document-text'
import { DownloadMinimalisticIcon } from '@solar-icons/react/linear/download-minimalistic'
import { EyeIcon } from '@solar-icons/react/linear/eye'
import { EyeClosedIcon } from '@solar-icons/react/linear/eye-closed'
import { FolderIcon } from '@solar-icons/react/linear/folder'
import { HamburgerMenuIcon } from '@solar-icons/react/linear/hamburger-menu'
import { HomeIcon } from '@solar-icons/react/linear/home'
import { KeyMinimalisticIcon } from '@solar-icons/react/linear/key-minimalistic'
import { KeyboardIcon } from '@solar-icons/react/linear/keyboard'
import { LaptopMinimalisticIcon } from '@solar-icons/react/linear/laptop-minimalistic'
import { LetterIcon } from '@solar-icons/react/linear/letter'
import { ListIcon } from '@solar-icons/react/linear/list'
import { LockKeyholeMinimalisticIcon } from '@solar-icons/react/linear/lock-keyhole-minimalistic'
import { MagnifierIcon } from '@solar-icons/react/linear/magnifier'
import { MaximizeIcon } from '@solar-icons/react/linear/maximize'
import { MinusIcon } from '@solar-icons/react/linear/minus'
import { MonitorIcon } from '@solar-icons/react/linear/monitor'
import { PanelLeftIcon } from '@solar-icons/react/linear/panel-left'
import { PanelLeftCloseIcon } from '@solar-icons/react/linear/panel-left-close'
import { PanelLeftOpenIcon } from '@solar-icons/react/linear/panel-left-open'
import { PauseIcon } from '@solar-icons/react/linear/pause'
import { Pen2Icon } from '@solar-icons/react/linear/pen-2'
import { PlayIcon } from '@solar-icons/react/linear/play'
import { PowerIcon } from '@solar-icons/react/linear/power'
import { QrCodeIcon } from '@solar-icons/react/linear/qr-code'
import { QuestionCircleIcon } from '@solar-icons/react/linear/question-circle'
import { RefreshIcon } from '@solar-icons/react/linear/refresh'
import { RestartIcon } from '@solar-icons/react/linear/restart'
import { SettingsIcon } from '@solar-icons/react/linear/settings'
import { SmartphoneIcon } from '@solar-icons/react/linear/smartphone'
import { StarIcon } from '@solar-icons/react/linear/star'
import { TargetIcon } from '@solar-icons/react/linear/target'
import { TextFieldIcon } from '@solar-icons/react/linear/text-field'
import { TransferHorizontalIcon } from '@solar-icons/react/linear/transfer-horizontal'
import { UndoLeftRoundIcon } from '@solar-icons/react/linear/undo-left-round'
import { UserRoundedIcon } from '@solar-icons/react/linear/user-rounded'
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
  bell: BellIcon,
  menu: HamburgerMenuIcon,
  star: StarIcon,
  done: CheckCircleIcon,
  replay: RestartIcon,
  copy: CopyIcon,
  close: CloseIcon,
  zoom: MaximizeIcon,
  pause: PauseIcon,
  play: PlayIcon,
  chevron: AltArrowRightIcon,
  card: CardIcon,
  contract: Pen2Icon,
  menuClose: PanelLeftCloseIcon,
  menuOpen: PanelLeftOpenIcon,
  chat: ChatSquareLineIcon,
  clock: ClockCircleIcon,
  down: AltArrowDownIcon,
  up: AltArrowUpIcon,
  settings: SettingsIcon,
  phone: SmartphoneIcon,
  download: DownloadMinimalisticIcon,
  eye: EyeIcon,
  eyeClosed: EyeClosedIcon,
  key: KeyMinimalisticIcon,
  computer: MonitorIcon,
  laptop: LaptopMinimalisticIcon,
  lock: LockKeyholeMinimalisticIcon,
  mail: LetterIcon,
  plus: AddIcon,
  minus: MinusIcon,
  camera: CameraIcon,
  power: PowerIcon,
  qr: QrCodeIcon,
  receipt: BillListIcon,
  refresh: RefreshIcon,
  swap: TransferHorizontalIcon,
  user: UserRoundedIcon,
  left: AltArrowLeftIcon,
  calendar: CalendarIcon,
  task: CheckSquareIcon,
  home: HomeIcon,
  question: QuestionCircleIcon,
  warning: DangerCircleIcon,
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
