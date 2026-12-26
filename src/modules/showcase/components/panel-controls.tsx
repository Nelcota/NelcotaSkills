import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

type PanelControlsProps = {
  isPlaying: boolean
  onToggle: () => void
}

/** Pauses or resumes what moves on its own. */
export const PanelControls = ({ isPlaying, onToggle }: PanelControlsProps) => {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="inline-flex min-h-11 press items-center gap-1.5 rounded-pill px-3 text-note text-text-muted hover:text-text motion-reduce:hidden"
    >
      <Icon
        key={isPlaying ? 'pause' : 'play'}
        name={isPlaying ? 'pause' : 'play'}
        className="size-3.5 animate-pop"
      />

      {t(isPlaying ? 'showcase.pause' : 'showcase.play')}
    </button>
  )
}
