import { Initials } from './initials'

type AvatarColor = 'graphite' | 'green' | 'orange' | 'sand' | 'steel'

/** The background of the letters, each with a color of text that reads on it. */
const COLORS = {
  graphite: 'bg-avatar-graphite text-avatar-light!',
  orange: 'bg-avatar-orange text-avatar-dark!',
  sand: 'bg-avatar-sand text-avatar-dark!',
  steel: 'bg-avatar-steel text-avatar-light!',
  green: 'bg-avatar-green text-avatar-dark!',
} as const satisfies Record<AvatarColor, string>

type AvatarProps = {
  /** The person's name, or the e-mail of who has none yet. */
  name: string
  photo: string | null
  color: AvatarColor
  className?: string
}

/** The person: the photo they chose, or the letters of the name in the color they chose. */
export const Avatar = ({ name, photo, color, className = 'size-9 text-note' }: AvatarProps) => {
  if (photo !== null) {
    return (
      <img
        src={photo}
        alt=""
        className={`shrink-0 rounded-pill object-cover ${className}`}
      />
    )
  }

  return (
    <Initials
      name={name}
      className={`${COLORS[color]} ${className}`}
    />
  )
}
