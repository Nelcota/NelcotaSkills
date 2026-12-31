import { useRef, useState, type ReactNode, type RefObject } from 'react'

import { t } from '#shared/i18n'

import { ASSISTANTS } from './assistants'
import { Icon } from './icon'
import { useCopy } from './use-copy'

/** Where the text is pasted: the conversation with an assistant, or a terminal. */
export type PastePlace = 'chat' | 'terminal'

const TerminalTop = () => {
  return (
    <div className="flex items-center gap-4 text-note text-muted">
      <span
        aria-hidden="true"
        className="flex gap-2 *:size-2.5 *:rounded-pill *:bg-lift-chosen"
      >
        <i />
        <i />
        <i />
      </span>

      {t('paste.terminal')}
    </div>
  )
}

const ChatTop = () => {
  return (
    <ul
      aria-label={t('paste.assistants')}
      className="flex items-center gap-3.5"
    >
      {Object.values(ASSISTANTS).map(({ name, logo }) => (
        <li key={name}>
          <img
            src={logo}
            alt={name}
            title={name}
            width={20}
            height={20}
          />
        </li>
      ))}
    </ul>
  )
}

const TOPS = { chat: ChatTop, terminal: TerminalTop } as const

const TEXT = {
  chat: 'ml-auto w-fit max-w-form rounded-box rounded-br-check bg-lift-chosen px-5 py-3.5 text-pretty',
  terminal: 'font-mono text-info',
} as const satisfies Record<PastePlace, string>

const REFUSED = 'rounded-box bg-info p-5 text-ink'

type PasteWindowProps = {
  place: PastePlace
  text: string
  /** How the text is laid out, when it is more than its own words. */
  children?: ReactNode
  /** What the button copies: a message, a command. */
  label: string
  isMain?: boolean
  /** Inside another block, which already says where the text goes. */
  isInner?: boolean
  onCopy: (isWritten: boolean) => void
}

type WordsProps = Pick<PasteWindowProps, 'place' | 'children'> & {
  words: RefObject<HTMLParagraphElement | null>
  isRefused: boolean
}

/** A message of the person's, or a line of the terminal. */
const Words = ({ place, words, isRefused, children }: WordsProps) => {
  return (
    <div className="my-auto flex items-start">
      {place === 'terminal' && (
        <span
          aria-hidden="true"
          className="mr-3 font-mono text-accent select-none before:content-['>']"
        />
      )}

      <p
        ref={words}
        className={`wrap-anywhere ${isRefused ? REFUSED : TEXT[place]}`}
      >
        {children}
      </p>
    </div>
  )
}

/** Copies the text, or leaves it selected when the browser refuses. */
const useCopyWords = (text: string, onCopy: PasteWindowProps['onCopy']) => {
  const words = useRef<HTMLParagraphElement>(null)
  const { isCopied, copy } = useCopy()
  const [isRefused, setIsRefused] = useState(false)

  const copyText = async () => {
    const isWritten = await copy(text)

    setIsRefused(!isWritten)
    onCopy(isWritten)

    if (!isWritten && words.current !== null) {
      globalThis.getSelection()?.selectAllChildren(words.current)
    }
  }

  return { words, isCopied, isRefused, copyText }
}

type CopyButtonProps = {
  label: string
  isMain: boolean
  isCopied: boolean
  onPress: () => void
}

const CopyButton = ({ label, isMain, isCopied, onPress }: CopyButtonProps) => {
  return (
    <button
      type="button"
      onClick={onPress}
      className={`button w-full ${isMain ? 'button-light' : 'button-outline'}`}
    >
      <Icon
        name={isCopied ? 'check' : 'copy'}
        className="size-4.5"
      />

      <span aria-live="polite">{isCopied ? t('ui.copied') : label}</span>
    </button>
  )
}

/**
 * A text drawn as it will look where it is pasted. It has no field, caret or send button, so that
 * nobody tries to write here. Without a clipboard, the text comes selected.
 */
export const PasteWindow = (props: PasteWindowProps) => {
  const { place, text, children = text, label, isMain = false, isInner = false } = props
  const { onCopy } = props

  const Top = TOPS[place]

  const { words, isCopied, isRefused, copyText } = useCopyWords(text, onCopy)

  return (
    <div
      className={isInner ? 'grid gap-5 p-4.5' : 'tile flex flex-1 flex-col gap-8 p-5 lg:p-6'}
    >
      {!isInner && <Top />}

      <Words
        place={place}
        words={words}
        isRefused={isRefused}
      >
        {children}
      </Words>

      <CopyButton
        label={label}
        isMain={isMain}
        isCopied={isCopied}
        onPress={() => void copyText()}
      />
    </div>
  )
}
