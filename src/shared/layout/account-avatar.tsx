import { type Account, readSettings, useSession } from '#shared/backend'
import { Avatar } from '#shared/ui'

type AccountAvatarProps = {
  account: Account
  className?: string
}

/** Who is signed in, as they chose to appear. */
export const AccountAvatar = ({ account, className }: AccountAvatarProps) => {
  const { avatarColor } = readSettings(useSession())

  return (
    <Avatar
      name={account.name ?? account.email}
      photo={account.photo ?? null}
      color={avatarColor}
      {...(className === undefined ? {} : { className })}
    />
  )
}
