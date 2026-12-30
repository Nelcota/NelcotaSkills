import { useNavigate } from '@tanstack/react-router'

import { backend } from '#shared/backend'

/** Leaves the account and goes back to the door. */
export const useSignOut = () => {
  const navigate = useNavigate()

  return async () => {
    await backend.account.signOut()
    await navigate({ to: '/entrar' })
  }
}
