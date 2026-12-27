import { CommandText } from './command-text'

type CommandLineProps = {
  command: string
}

/** The terminal line that installs a skill, for places with a copy button of their own beside it. */
export const CommandLine = ({ command }: CommandLineProps) => {
  return (
    <code className="block w-full rounded-field border border-border-strong bg-surface px-4 py-3.5 text-left font-mono text-note leading-6 wrap-break-word text-text md:px-5">
      <CommandText command={command} />
    </code>
  )
}
